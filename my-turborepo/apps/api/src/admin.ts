import { Router } from "express";
import { PrismaClient } from "@prisma/client";
import {
  audit,
  check,
  field,
  invite,
  membership,
  owner,
  parseGrants,
} from "./access";

export function adminRouter(db: PrismaClient) {
  const r = Router();
  r.use(async (req, res, next) => {
    const tenantId = field(req.header("X-Tenant-Id"));
    const member = await membership(db, res.locals.actorId, tenantId);
    check(owner(member.persona));
    res.locals.admin = member;
    next();
  });
  r.get("/users", async (_req, res) => {
    const { tenantId } = res.locals.admin;
    const members = await db.tenantMembership.findMany({
      where: { tenantId },
      select: {
        id: true,
        active: true,
        persona: true,
        user: { select: { name: true, email: true, phone: true } },
        grants: true,
      },
    });
    const pending = await db.invitation.findMany({
      where: {
        tenantId,
        claimedAt: null,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: {
        id: true,
        contact: true,
        name: true,
        persona: true,
        expiresAt: true,
      },
    });
    res.json({ members, pending });
  });
  r.post("/projects", async (req, res) => {
    const { tenantId, userId } = res.locals.admin;
    const project = await db.$transaction(async (tx) => {
      const entry = await tx.project.create({
        data: {
          tenantId,
          name: field(req.body.name),
          code: field(req.body.code),
        },
      });
      await audit(tx, tenantId, userId, "Project", entry.id, "CREATED");
      return entry;
    });
    res.json(project);
  });
  r.post("/invite", async (req, res) => {
    const { tenantId, userId, persona } = res.locals.admin;
    const isOwner = req.body.owner === true;
    check(!isOwner || persona === "ORIGINAL_OWNER");
    res.json(
      await db.$transaction((tx) =>
        invite(tx, tenantId, userId, isOwner ? "OWNER" : "MEMBER", req.body),
      ),
    );
  });
  r.post("/invitations/:id/revoke", async (req, res) => {
    const { tenantId, userId, persona } = res.locals.admin;
    const id = field(req.params.id);
    await db.$transaction(async (tx) => {
      const changed = await tx.invitation.updateMany({
        where: {
          id,
          tenantId,
          claimedAt: null,
          revokedAt: null,
          ...(persona === "ORIGINAL_OWNER" ? {} : { persona: "MEMBER" }),
        },
        data: { revokedAt: new Date() },
      });
      check(changed.count === 1);
      await audit(tx, tenantId, userId, "Invitation", id, "REVOKED");
    });
    res.json({ ok: true });
  });
  r.post("/members/:id", async (req, res) => {
    const { tenantId, userId } = res.locals.admin;
    const id = field(req.params.id);
    await db.$transaction(
      async (tx) => {
        const member = await tx.tenantMembership.findFirst({
          where: { id, tenantId, persona: "MEMBER" },
          include: { grants: true },
        });
        check(member, 403, "Owner access is protected");
        const grants = await parseGrants(tx, tenantId, req.body.grants);
        const active = req.body.active;
        check(typeof active === "boolean", 400, "Choose an access status");
        await tx.tenantMembership.update({
          where: { id, tenantId, persona: "MEMBER" },
          data: { active, grants: { deleteMany: {}, create: grants } },
        });
        // A suspended session must not spring back to life on later reactivation.
        await tx.loginSession.deleteMany({ where: { userId: member.userId } });
        await audit(
          tx,
          tenantId,
          userId,
          "TenantMembership",
          id,
          "ACCESS_CHANGED",
          { before: member, active, grants },
        );
      },
      { isolationLevel: "Serializable" },
    );
    res.json({ ok: true });
  });
  return r;
}
