import { Router, type Request, type Response } from "express";
import { PrismaClient } from "@prisma/client";
import {
  audit,
  check,
  digest,
  field,
  membership,
  origin,
  owner,
  parseGrants,
  phone,
  token,
  workspace,
  type Tx,
} from "./access";
import { type Providers } from "./providers";
import { adminRouter } from "./admin";

const minute = 60000;
const age = 8 * 60 * minute;
const since = (ms: number) => new Date(Date.now() - ms);
function cookie() {
  const secure = origin().startsWith("https:");
  check(
    secure || process.env.NODE_ENV !== "production",
    503,
    "Configure HTTPS WEB_ORIGIN",
  );
  return {
    name: secure ? "__Host-cf" : "cf-session",
    options: { secure, path: "/", httpOnly: true, sameSite: "lax" as const },
  };
}
function sessionId(req: Request) {
  const name = cookie().name + "=";
  return digest(
    req.headers.cookie
      ?.split(/;\s*/)
      .find((c) => c.startsWith(name))
      ?.slice(name.length) || "",
  );
}
async function current(db: PrismaClient, req: Request) {
  const id = sessionId(req);
  if (id === digest("")) return null;
  return db.loginSession.findFirst({
    where: { digest: id, expiresAt: { gt: new Date() } },
  });
}
async function openInvite(tx: Tx, secret: string) {
  return tx.invitation.findFirst({
    where: {
      digest: digest(secret),
      revokedAt: null,
      claimedAt: null,
      expiresAt: { gt: new Date() },
    },
  });
}
type Identity = { sub: string; email: string } | { phone: string };
async function finish(
  db: PrismaClient,
  req: Request,
  res: Response,
  identity: Identity,
) {
  const google = "sub" in identity;
  const contact = google ? identity.email.toLowerCase() : identity.phone;
  const secret = req.body.invite ? field(req.body.invite) : "";
  const link = req.body.link === true;
  const raw = token();
  const result = await db.$transaction(
    async (tx) => {
      const invitation = secret ? await openInvite(tx, secret) : null;
      if (secret)
        check(
          invitation && invitation.contact === contact && !link,
          403,
          "Invitation expired or login does not match",
        );
      const existing = await tx.user.findUnique({
        where: google ? { googleSub: identity.sub } : { phone: identity.phone },
      });
      const data = google
        ? { googleSub: identity.sub, email: contact }
        : { phone: identity.phone };
      let user = existing;
      if (link) {
        const session = await tx.loginSession.findUnique({
          where: { digest: sessionId(req) },
          include: { user: true },
        });
        check(
          session &&
            session.createdAt > since(5 * minute) &&
            session.expiresAt > new Date(),
          403,
          "Sign in again before linking",
        );
        check(
          !existing && !(google ? session.user.googleSub : session.user.phone),
          409,
          "Login already linked",
        );
        user = await tx.user.update({ where: { id: session.userId }, data });
        await tx.loginSession.deleteMany({ where: { userId: user.id } });
      } else if (!user && invitation) {
        // Reclaim only a legacy profile with no verified login or active membership.
        const legacy = google
          ? await tx.user.findFirst({
              where: {
                email: contact,
                googleSub: null,
                phone: null,
                memberships: { none: { active: true } },
              },
            })
          : null;
        user = legacy
          ? await tx.user.update({
              where: { id: legacy.id },
              data: { name: invitation.name, ...data },
            })
          : await tx.user.create({ data: { name: invitation.name, ...data } });
      }
      check(user, 403, "An invitation from an Owner is required");
      if (invitation) {
        const { tenantId, persona, invitedBy } = invitation;
        if (invitedBy) {
          const inviter = await membership(tx, invitedBy, tenantId);
          check(
            owner(inviter.persona) &&
              (!owner(persona) || inviter.persona === "ORIGINAL_OWNER"),
          );
        } else check(persona === "ORIGINAL_OWNER");
        const claimed = await tx.invitation.updateMany({
          where: {
            id: invitation.id,
            claimedAt: null,
            revokedAt: null,
            expiresAt: { gt: new Date() },
          },
          data: { claimedAt: new Date() },
        });
        check(claimed.count === 1, 409, "Invitation already used");
        const grants = owner(persona)
          ? []
          : await parseGrants(tx, tenantId, invitation.grants);
        const prior = await tx.tenantMembership.findUnique({
          where: { tenantId_userId: { tenantId, userId: user.id } },
        });
        if (prior) {
          check(
            (!prior.active && prior.persona !== "MEMBER") ||
              (prior.active && !owner(prior.persona) && persona === "OWNER"),
            409,
            "Already a member. Manage access instead.",
          );
          await tx.tenantMembership.update({
            where: { id: prior.id },
            data: {
              persona,
              active: true,
              grants: { deleteMany: {}, create: grants },
            },
          });
        } else
          await tx.tenantMembership.create({
            data: {
              tenantId,
              userId: user.id,
              persona,
              grants: { create: grants },
            },
          });
        await audit(
          tx,
          tenantId,
          user.id,
          "Invitation",
          invitation.id,
          "ACCEPTED",
          { persona },
        );
      }
      const profile = await workspace(tx, user.id);
      check(profile.tenants.length, 403, "No active company access");
      await tx.loginSession.deleteMany({
        where: {
          OR: [{ digest: sessionId(req) }, { expiresAt: { lt: new Date() } }],
        },
      });
      await tx.loginSession.create({
        data: {
          digest: digest(raw),
          userId: user.id,
          expiresAt: new Date(Date.now() + age),
        },
      });
      return profile;
    },
    { isolationLevel: "Serializable" },
  );
  res
    .cookie(cookie().name, raw, { ...cookie().options, maxAge: age })
    .json(result);
}

async function reserve(
  db: PrismaClient,
  ipHash: string,
  number: string | null,
) {
  const raw = token();
  // Serialize only the short budget reservation, never the provider request.
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(418623777)`;
    const challenges = tx.loginChallenge;
    const hour = 60 * minute;
    await challenges.deleteMany({
      where: { createdAt: { lt: since(24 * hour) } },
    });
    const count = (
      where: import("@prisma/client").Prisma.LoginChallengeWhereInput,
    ) => challenges.count({ where });
    if (number) {
      const cap = Number(process.env.SMS_DAILY_CAP ?? 25);
      const recent = await challenges.findMany({
        where: { phone: number },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true, attempts: true },
      });
      check(
        Number.isSafeInteger(cap) &&
          cap > 0 &&
          recent.length < 5 &&
          !recent.some((r) => r.createdAt > since(minute)) &&
          recent.filter((r) => r.createdAt > since(15 * minute)).length < 3 &&
          recent
            .filter((r) => r.createdAt > since(30 * minute))
            .reduce((n, r) => n + r.attempts, 0) < 5 &&
          (await count({
            ipHash,
            phone: { not: null },
            createdAt: { gt: since(hour) },
          })) < 20 &&
          (await count({ phone: { not: null } })) < cap,
        429,
        "Code request limit reached. Try later or use Google.",
      );
    } else
      check(
        (await count({
          ipHash,
          phone: null,
          createdAt: { gt: since(15 * minute) },
        })) < 120,
        429,
        "Too many sign-in requests",
      );
    await challenges.create({
      data: {
        digest: digest(raw),
        phone: number,
        ipHash,
        expiresAt: new Date(Date.now() + (number ? 5 : 10) * minute),
      },
    });
  });
  return raw;
}
export function authRouter(db: PrismaClient, service: Providers) {
  const r = Router();
  r.use((req, res, next) => {
    const source = req.header("Origin");
    if (source) check(source === origin());
    res.vary("Origin");
    res.set({
      "Access-Control-Allow-Origin": origin(),
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Allow-Headers":
        "Content-Type, Idempotency-Key, X-Tenant-Id, X-Project-Id, X-ConstructFin",
      "Cache-Control": "no-store",
    });
    if (req.method === "OPTIONS") {
      res.sendStatus(204);
      return;
    }
    if (req.method === "POST")
      check(
        req.header("X-ConstructFin") === "1" && req.is("application/json"),
        403,
        "Invalid request origin or content type",
      );
    next();
  });
  r.get("/auth/session", async (req, res) => {
    const session = await current(db, req);
    const profile = session ? await workspace(db, session.userId) : null;
    res.json({
      user: profile?.tenants.length ? profile : null,
      clientId: service.clientId,
      sms: service.sms,
    });
  });
  r.post("/auth/logout", async (req, res) => {
    await db.loginSession.deleteMany({ where: { digest: sessionId(req) } });
    res.clearCookie(cookie().name, cookie().options).json({ ok: true });
  });
  r.post("/auth/nonce", async (req, res) => {
    check(service.clientId, 503, "Google login unavailable");
    res.json({ nonce: await reserve(db, digest(req.ip || ""), null) });
  });
  r.post("/auth/google", async (req, res) => {
    const nonce = field(req.body.nonce);
    const used = await db.loginChallenge.updateMany({
      where: {
        digest: digest(nonce),
        phone: null,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { consumedAt: new Date() },
    });
    check(
      used.count === 1 && typeof req.body.credential === "string",
      401,
      "Sign in again",
    );
    await finish(
      db,
      req,
      res,
      await service.google(req.body.credential, nonce),
    );
  });
  r.post("/auth/otp/send", async (req, res) => {
    check(service.sms, 503, "Mobile sign-in unavailable");
    const number = phone(req.body.phone);
    const invitation = req.body.invite
      ? await openInvite(db, field(req.body.invite))
      : null;
    const existing = await db.user.findFirst({
      where: { phone: number, memberships: { some: { active: true } } },
    });
    const session = req.body.link === true ? await current(db, req) : null;
    if (req.body.link === true)
      check(
        session && session.createdAt > since(5 * minute),
        403,
        "Sign in again before linking a mobile number",
      );
    const linking =
      session &&
      session.createdAt > since(5 * minute) &&
      (await db.user.count({
        where: {
          id: session.userId,
          phone: null,
          memberships: { some: { active: true } },
        },
      }));
    if (!existing && invitation?.contact !== number && !linking) {
      res.json({ challenge: token() });
      return;
    }
    const challenge = await reserve(db, digest(req.ip || ""), number);
    const providerId = await service.send(number);
    await db.loginChallenge.update({
      where: { digest: digest(challenge) },
      data: { providerId },
    });
    res.json({ challenge });
  });
  r.post("/auth/otp/verify", async (req, res) => {
    const id = digest(field(req.body.challenge));
    const otp = field(req.body.otp);
    check(/^\d{4,8}$/.test(otp), 400, "Enter the numeric code");
    const row = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(418623777)`;
      const item = await tx.loginChallenge.findUnique({
        where: { digest: id },
      });
      check(
        item?.phone &&
          item.providerId &&
          !item.consumedAt &&
          item.expiresAt > new Date(),
        401,
        "Invalid or expired code",
      );
      const recent = await tx.loginChallenge.aggregate({
        where: { phone: item.phone, createdAt: { gt: since(30 * minute) } },
        _sum: { attempts: true },
      });
      check((recent._sum.attempts ?? 0) < 5, 429, "Try again in 30 minutes");
      await tx.loginChallenge.update({
        where: { digest: id },
        data: { attempts: { increment: 1 } },
      });
      return { phone: item.phone, providerId: item.providerId };
    });
    check(
      await service.verify(row.providerId, otp),
      401,
      "Invalid or expired code",
    );
    const used = await db.loginChallenge.updateMany({
      where: { digest: id, consumedAt: null, expiresAt: { gt: new Date() } },
      data: { consumedAt: new Date(), attempts: { decrement: 1 } },
    });
    check(used.count === 1, 401, "Code already used or expired");
    await finish(db, req, res, { phone: row.phone });
  });
  r.use(async (req, res, next) => {
    const session = await current(db, req);
    check(session, 401, "Sign in to continue");
    res.locals.actorId = session.userId;
    next();
  });
  r.use("/admin", adminRouter(db));
  return r;
}
