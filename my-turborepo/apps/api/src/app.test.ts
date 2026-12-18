import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { createDefaultApp } from "./app";
import { mayDecide } from "./review";
import { phone, type Scope } from "./access";
import type { ApprovalRequest } from "@prisma/client";

test("unconfigured methods and missing credentials fail closed", async (t) => {
  const db = new PrismaClient();
  const app = createDefaultApp(db, {
    sms: false,
    google: async () => {
      throw Error();
    },
    send: async () => {
      throw Error();
    },
    verify: async () => false,
  });
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    server.close();
    await db.$disconnect();
  });
  await new Promise<void>((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  const address = server.address();
  assert(address && typeof address === "object");
  const base = "http://127.0.0.1:" + address.port;
  for (const path of [
    "/ledger",
    "/admin/users",
    "/projects/p/profit-loss",
    "/projects/p/close-out.xlsx",
    "/projects/p/tally.xml",
    "/operations/1",
    "/approvals",
  ]) {
    assert.equal((await fetch(base + path)).status, 401);
  }
  for (const path of [
    "/staging",
    "/staging/1/approve",
    "/stock/items",
    "/admin/invite",
    "/auth/otp/send",
    "/auth/nonce",
  ]) {
    const headers = { "Content-Type": "application/json" };
    assert.equal(
      (await fetch(base + path, { method: "POST", headers, body: "{}" }))
        .status,
      403,
    );
    const result = await fetch(base + path, {
      method: "POST",
      headers: { ...headers, "X-ConstructFin": "1" },
      body: "{}",
    });
    assert.equal(result.status, path.startsWith("/auth/") ? 503 : 401);
  }
});

test("Indian phone variants share a single rate-limit identity", () => {
  assert.equal(phone("98765 43210"), phone("+919876543210"));
  assert.equal(phone("919876543210"), phone("9876543210"));
  assert.throws(() => phone("+12025550123"));
});

for (const role of [
  "OWNER",
  "ACCOUNTANT",
  "APPROVER",
  "SITE_MANAGER",
] as const) {
  test(role + " cannot double approve or decide their own submission", () => {
    const scope: Scope = {
      role,
      actorId: "actor",
      name: "Actor",
      tenantId: "tenant",
      projectId: "project",
    };
    const row = {
      status: "SUBMITTED",
      submittedBy: "other",
      role: "SITE_MANAGER",
      projectId: scope.projectId,
    } as ApprovalRequest;
    assert.equal(
      mayDecide(scope, row),
      role === "OWNER" || role === "APPROVER",
    );
    assert.equal(
      mayDecide(scope, { ...row, role: "ACCOUNTANT" }),
      role === "OWNER",
    );
    assert.equal(mayDecide(scope, { ...row, submittedBy: "actor" }), false);
    assert.equal(mayDecide(scope, { ...row, status: "APPROVED" }), false);
    assert.equal(mayDecide(scope, { ...row, status: "REJECTED" }), false);
    assert.equal(mayDecide(scope, { ...row, projectId: "other" }), false);
  });
}
