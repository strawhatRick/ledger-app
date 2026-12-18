import { createHash, randomBytes } from "node:crypto";
import { Prisma, PrismaClient, ProjectRole } from "@prisma/client";
import { HttpError } from "./http-errors";

export type Tx = Prisma.TransactionClient;
export type Scope = {
  tenantId: string;
  projectId: string;
  actorId: string;
  name: string;
  role: ProjectRole | "OWNER";
};
export function check(
  value: unknown,
  status = 403,
  message = "Access denied",
): asserts value {
  if (!value) throw new HttpError(status, message);
}
export function field(value: unknown) {
  check(
    typeof value === "string" && value.trim() && value.length <= 300,
    400,
    "A required value is missing or invalid",
  );
  return value.trim();
}
export const token = () => randomBytes(32).toString("hex");
export const digest = (raw: string) =>
  createHash("sha256").update(raw).digest("hex");
export const json = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value));
export const owner = (role: string) =>
  role === "ORIGINAL_OWNER" || role === "OWNER";
export const origin = () =>
  new URL(process.env.WEB_ORIGIN || "http://localhost:3000").origin;
export function phone(value: unknown) {
  const number = field(value)
    .replace(/[ ()-]/g, "")
    .replace(/^(?:\+?91)(?=\d{10}$)/, "");
  check(/^[6-9]\d{9}$/.test(number), 400, "Use a valid Indian mobile number");
  return "+91" + number;
}
export function audit(
  tx: Tx,
  tenantId: string,
  actorId: string | null,
  entityType: string,
  entityId: string,
  action: string,
  details: unknown = {},
) {
  return tx.auditEvent.create({
    data: {
      tenantId,
      actorId,
      entityType,
      entityId,
      action,
      payload: json(details),
    },
  });
}
export async function membership(tx: Tx, userId: string, tenantId: string) {
  const member = await tx.tenantMembership.findUnique({
    where: { tenantId_userId: { tenantId, userId } },
    include: { grants: true, user: true },
  });
  check(member?.active);
  return member;
}
export async function scopeFor(
  tx: Tx,
  actorId: string,
  tenantId: string,
  projectId: string,
): Promise<Scope> {
  const member = await membership(tx, actorId, tenantId);
  const role = owner(member.persona)
    ? "OWNER"
    : member.grants.find((g) => g.projectId === projectId)?.role;
  check(
    role && (await tx.project.count({ where: { id: projectId, tenantId } })),
  );
  return { actorId, tenantId, projectId, role, name: member.user.name };
}
export async function workspace(tx: Tx, userId: string) {
  const user = await tx.user.findUniqueOrThrow({
    where: { id: userId },
    include: {
      memberships: {
        where: { active: true },
        include: {
          grants: true,
          tenant: { include: { projects: { orderBy: { name: "asc" } } } },
        },
      },
    },
  });
  const tenants = user.memberships.map((m) => ({
    id: m.tenantId,
    name: m.tenant.name,
    original: m.persona === "ORIGINAL_OWNER",
    owner: owner(m.persona),
    projects: m.tenant.projects.flatMap((p) => {
      const role = owner(m.persona)
        ? "OWNER"
        : m.grants.find((g) => g.projectId === p.id)?.role;
      return role ? [{ id: p.id, name: p.name, code: p.code, role }] : [];
    }),
  }));
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    tenants,
  };
}
export async function parseGrants(tx: Tx, tenantId: string, input: unknown) {
  check(
    Array.isArray(input) && input.length > 0,
    400,
    "Assign at least one project",
  );
  const grants = input.map((g) => {
    const projectId = field(g?.projectId);
    check(
      Object.values(ProjectRole).includes(g.role),
      400,
      "Invalid project role",
    );
    return { projectId, role: g.role as ProjectRole };
  });
  check(
    (await tx.project.count({
      where: { tenantId, id: { in: grants.map((g) => g.projectId) } },
    })) === grants.length,
    400,
    "Invalid or duplicate project assignment",
  );
  return grants;
}
export async function invite(
  tx: Tx,
  tenantId: string,
  invitedBy: string | null,
  persona: string,
  input: { name: string; contact: string; grants?: unknown },
) {
  const name = field(input.name);
  const raw = field(input.contact).toLowerCase();
  const contact = raw.includes("@") ? raw : phone(raw);
  check(
    !raw.includes("@") || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw),
    400,
    "Invalid email",
  );
  const known = await tx.tenantMembership.findFirst({
    where: {
      tenantId,
      user: contact.includes("@") ? { email: contact } : { phone: contact },
    },
  });
  check(
    !known ||
      (!known.active && known.persona !== "MEMBER") ||
      (known.active && !owner(known.persona) && persona === "OWNER"),
    409,
    "Already a member. Manage access instead.",
  );
  const grants = owner(persona)
    ? []
    : await parseGrants(tx, tenantId, input.grants);
  const secret = token();
  await tx.invitation.updateMany({
    where: {
      tenantId,
      contact,
      claimedAt: null,
      revokedAt: null,
      expiresAt: { lte: new Date() },
    },
    data: { revokedAt: new Date() },
  });
  const row = await tx.invitation.create({
    data: {
      tenantId,
      invitedBy,
      contact,
      name,
      persona,
      grants,
      digest: digest(secret),
      expiresAt: new Date(Date.now() + 48 * 3600000),
    },
  });
  await audit(tx, tenantId, invitedBy, "Invitation", row.id, "INVITED", {
    persona,
    grants,
  });
  return {
    link: origin() + "/login#invite=" + secret,
    expiresAt: row.expiresAt,
  };
}
export async function provision(
  db: PrismaClient,
  slug: string,
  company: string,
  name: string,
  contact: string,
) {
  return db.$transaction(
    async (tx) => {
      const tenant = await tx.tenant.upsert({
        where: { slug: field(slug) },
        create: { slug: field(slug), name: field(company) },
        update: {},
      });
      check(
        tenant.name === company,
        409,
        "Existing company name does not match",
      );
      check(
        !(await tx.tenantMembership.count({
          where: { tenantId: tenant.id, active: true },
        })),
        409,
        "Company already provisioned",
      );
      await tx.invitation.updateMany({
        where: { tenantId: tenant.id, claimedAt: null, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      return invite(tx, tenant.id, null, "ORIGINAL_OWNER", { name, contact });
    },
    { isolationLevel: "Serializable" },
  );
}
