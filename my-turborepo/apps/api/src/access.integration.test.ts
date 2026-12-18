import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { createDefaultApp } from "./app";
import { digest, provision } from "./access";
import type { Providers } from "./providers";

const schema =
  process.env.DATABASE_URL &&
  new URL(process.env.DATABASE_URL).searchParams.get("schema");
test(
  "Verified membership, isolated projects, single-review postings and OTP limits",
  {
    skip:
      !schema?.startsWith("auth_check_") &&
      "Requires a dedicated auth_check_ test schema",
  },
  async (t) => {
    const db = new PrismaClient();
    const slug = "access-" + crypto.randomUUID();
    const email = (role: string) => role + "-" + slug + "@example.test";
    const sent: string[] = [];
    const service: Providers = {
      clientId: "integration-only",
      sms: true,
      async google(credential) {
        return { email: credential, sub: credential };
      },
      async send(number) {
        sent.push(number);
        return "test-id";
      },
      async verify(id, code) {
        return id === "test-id" && code === "123456";
      },
    };
    const challenges: string[] = [];
    const server = createDefaultApp(db, service).listen(0, "127.0.0.1");
    t.after(async () => {
      server.close();
      await db.loginChallenge.deleteMany({
        where: { digest: { in: challenges } },
      });
      await db.$disconnect();
    });
    await new Promise<void>((resolve, reject) => {
      server.once("listening", resolve);
      server.once("error", reject);
    });
    const address = server.address();
    assert(address && typeof address === "object");
    const base = "http://127.0.0.1:" + address.port;
    const first = await provision(db, slug, "Test Co", "Root", email("root"));
    const tenantId = (await db.tenant.findUniqueOrThrow({ where: { slug } }))
      .id;
    const p = (
      await db.project.create({ data: { name: "P", tenantId, code: "P" } })
    ).id;
    const other = (
      await db.project.create({ data: { name: "Q", tenantId, code: "Q" } })
    ).id;
    const foreign = await db.tenant.create({
      data: { slug: slug + "-2", name: "Other" },
    });
    const outside = (
      await db.project.create({
        data: { tenantId: foreign.id, code: "P", name: "Outside" },
      })
    ).id;
    async function request(
      cookie: string,
      path: string,
      body?: unknown,
      expected = 200,
      headers: Record<string, string> = {},
    ) {
      const response = await fetch(base + path, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          cookie,
          "X-ConstructFin": "1",
          "Content-Type": "application/json",
          "X-Tenant-Id": tenantId,
          "X-Project-Id": p,
          ...headers,
        },
        body: JSON.stringify(body),
      });
      const text = await response.text();
      assert.equal(response.status, expected, path + " " + text.slice(0, 260));
      const data = JSON.parse(text);
      if (data.nonce || data.challenge)
        challenges.push(digest(data.nonce || data.challenge));
      return {
        data,
        cookie: response.headers.get("set-cookie")?.split(";")[0] ?? "",
      };
    }
    const secret = (link: string) => link.split("#invite=")[1];
    async function login(role: string, link?: string, status = 200) {
      const { nonce } = (await request("", "/auth/nonce", {})).data;
      return request(
        "",
        "/auth/google",
        { nonce, credential: email(role), invite: link && secret(link) },
        status,
      );
    }
    await request("", "/ledger", undefined, 401);
    await request("", "/auth/logout", {}, 403, {
      Origin: "https://unrelated.invalid",
    });
    await login("wrong", first.link, 403);
    const root = await login("root", first.link);
    assert.ok(root.cookie);
    await login("root", first.link, 403);
    await assert.rejects(
      provision(db, slug, "Test Co", "Fake", email("wrong")),
    );
    async function join(role: string, owner = false) {
      const link = (
        await request(root.cookie, "/admin/invite", {
          name: role,
          contact: email(role),
          owner,
          grants: [{ role, projectId: p }],
        })
      ).data.link;
      return login(role, link);
    }
    const site = await join("SITE_MANAGER");
    const accountant = await join("ACCOUNTANT");
    const reviewer = await join("APPROVER");
    const second = await join("second", true);
    await request(
      second.cookie,
      "/admin/invite",
      { name: "No", contact: email("no"), owner: true },
      403,
    );
    const team = (await request(root.cookie, "/admin/users")).data.members as {
      id: string;
      persona: string;
      user: { name: string };
    }[];
    const member = team.find((m) => m.user.name === "SITE_MANAGER")!;
    const grants = [{ role: "SITE_MANAGER", projectId: p }];
    for (const own of team.filter((m) => m.persona !== "MEMBER"))
      await request(
        root.cookie,
        "/admin/members/" + own.id,
        { active: false, grants },
        403,
      );
    await request(accountant.cookie, "/admin/users", undefined, 403);
    await request(site.cookie, "/ledger", undefined, 403);
    await request(
      site.cookie,
      "/projects/" + p + "/close-out.xlsx",
      undefined,
      403,
    );
    await request(
      accountant.cookie,
      "/projects/" + other + "/tally.xml",
      undefined,
      403,
      { "X-Project-Id": other },
    );
    await request(
      root.cookie,
      "/projects/" + outside + "/profit-loss",
      undefined,
      403,
      { "X-Project-Id": outside },
    );
    await request(root.cookie, "/ledger", undefined, 403, {
      "X-Project-Id": outside,
      "X-Tenant-Id": foreign.id,
    });
    await request(
      root.cookie,
      "/admin/invite",
      {
        name: "Wrong",
        contact: email("wrong"),
        grants: [{ projectId: outside, role: "APPROVER" }],
      },
      400,
    );
    const entry = {
      projectId: p,
      vendorName: "Vendor",
      partyId: "test",
      ledgerCategoryId: "test",
      entryType: "EXPENSE",
      amount: 300,
      entryDate: "2026-10-01",
    };
    await request(reviewer.cookie, "/staging", entry, 403);
    await request(site.cookie, "/staging", { ...entry, projectId: other }, 403);
    const create = async (cookie: string) =>
      (await request(cookie, "/staging", entry)).data.id;
    const id = await create(site.cookie);
    await request(accountant.cookie, "/staging/" + id + "/submit", {}, 409);
    await request(site.cookie, "/staging/" + id + "/submit", {}, 202);
    const pnl = async () =>
      (await request(root.cookie, "/projects/" + p + "/profit-loss")).data
        .expense;
    assert.equal(await pnl(), 0);
    await request(accountant.cookie, "/staging/" + id + "/approve", {}, 403);
    const wrongBatch = await db.postingBatch.create({
      data: { id: crypto.randomUUID(), projectId: other, label: "Q" },
    });
    await request(
      reviewer.cookie,
      "/staging/" + id + "/approve",
      { postingBatchId: wrongBatch.id },
      422,
    );
    const approve = "/approvals/" + id + "/approve";
    const decisions = await Promise.all(
      [reviewer, root].map((u) =>
        fetch(base + approve, {
          method: "POST",
          headers: {
            cookie: u.cookie,
            "X-ConstructFin": "1",
            "Content-Type": "application/json",
            "X-Tenant-Id": tenantId,
            "X-Project-Id": p,
          },
          body: "{}",
        }),
      ),
    );
    assert.deepEqual(decisions.map((r) => r.status).sort(), [200, 409]);
    assert.equal(await pnl(), 300);
    const manual = await create(accountant.cookie);
    await request(accountant.cookie, "/staging/" + manual + "/submit", {});
    assert.equal(await pnl(), 600);
    const reverse = (
      await request(
        accountant.cookie,
        "/ledger/" + manual + "/reverse",
        { reason: "Duplicate" },
        202,
      )
    ).data;
    assert.equal(await pnl(), 600);
    await request(
      reviewer.cookie,
      "/approvals/" + reverse.id + "/approve",
      {},
      403,
    );
    await request(second.cookie, "/approvals/" + reverse.id + "/approve", {});
    assert.equal(await pnl(), 300);
    await request(
      root.cookie,
      "/ledger/" + manual + "/reverse",
      { reason: "Again" },
      409,
    );
    const item = (
      await request(root.cookie, "/stock/items", {
        tenantId,
        sku: "A",
        name: "Bricks",
        unitOfMeasure: "each",
      })
    ).data;
    const location = (
      await request(root.cookie, "/stock/locations", {
        projectId: p,
        name: "Yard",
      })
    ).data;
    const movement = {
      projectId: p,
      tenantId,
      stockItemId: item.id,
      locationId: location.id,
      quantity: "10",
      unitCost: "3",
      approvedBy: "forged",
    };
    const receipt = (
      await request(site.cookie, "/stock/receipts", movement, 202)
    ).data;
    const balance = async () =>
      Number(
        (
          await request(
            site.cookie,
            "/projects/" +
              p +
              "/stock/" +
              item.id +
              "/locations/" +
              location.id +
              "/balance",
          )
        ).data.quantity,
      );
    assert.equal(await balance(), 0);
    await request(reviewer.cookie, "/approvals/" + receipt.id + "/approve", {});
    assert.equal(await balance(), 10);
    const adj = (
      await request(
        accountant.cookie,
        "/stock/adjustments",
        { ...movement, direction: "DECREASE" },
        202,
      )
    ).data;
    await request(
      reviewer.cookie,
      "/approvals/" + adj.id + "/approve",
      {},
      403,
    );
    await request(root.cookie, "/approvals/" + adj.id + "/reject", {}, 400);
    await request(root.cookie, "/approvals/" + adj.id + "/reject", {
      comment: "Wrong site",
    });
    assert.equal(await balance(), 10);
    const used = (
      await request(site.cookie, "/stock/consumptions", movement, 202)
    ).data;
    await request(root.cookie, "/approvals/" + used.id + "/approve", {});
    const consumed = await db.stockMovement.findFirst({
      where: { projectId: p, approvedBy: root.data.id },
    });
    assert.ok(consumed);
    assert.equal(await balance(), 0);
    const key = { "Idempotency-Key": crypto.randomUUID() };
    await request(accountant.cookie, "/stock/receipts", movement, 200, key);
    await request(accountant.cookie, "/stock/receipts", movement, 200, key);
    assert.equal(await balance(), 10);
    const operation = await db.asyncOperation.findFirstOrThrow({
      where: { tenantId, projectId: p, actorId: accountant.data.id },
    });
    await request(accountant.cookie, "/operations/" + operation.id);
    await request(root.cookie, "/operations/" + operation.id, undefined, 403);
    const foreignLocation = await db.stockLocation.create({
      data: { projectId: other, name: "Other yard" },
    });
    await request(
      site.cookie,
      "/stock/receipts",
      { ...movement, locationId: foreignLocation.id },
      403,
    );
    const customer = await db.customer.create({
      data: { tenantId, name: "Customer" },
    });
    const foreignAgreement = await db.customerAgreement.create({
      data: {
        customerId: customer.id,
        projectId: other,
        tenantId,
        agreementReference: "Other project",
        agreementDate: new Date(),
        summary: {},
        totalContractValue: 10000,
      },
    });
    await request(
      accountant.cookie,
      "/customer-payments",
      { agreementId: foreignAgreement.id, amount: 100 },
      403,
    );
    await request(
      accountant.cookie,
      "/customer-agreements/" + foreignAgreement.id + "/balance",
      undefined,
      403,
    );
    const agreementId = crypto.randomUUID();
    const agreementUnitId = crypto.randomUUID();
    const unit = await db.propertyUnit.create({
      data: { tenantId, projectId: p, code: "A", type: "FLAT" },
    });
    const baseDate = new Date("2026-04-01T00:00:00Z");
    await db.customerAgreement.create({
      data: {
        id: agreementId,
        tenantId,
        projectId: p,
        customerId: customer.id,
        agreementReference: "This project",
        agreementDate: baseDate,
        summary: {},
        status: "ACTIVE",
        totalContractValue: 10000,
        units: {
          create: {
            id: agreementUnitId,
            propertyUnitId: unit.id,
            agreedValue: 10000,
          },
        },
      },
    });
    const rule = await db.gstRule.create({
      data: {
        tenantId,
        key: "GST",
        taxableRate: 18,
        cgstRate: 9,
        sgstRate: 9,
        igstRate: 0,
        effectiveFrom: baseDate,
      },
    });
    await db.customerMilestone.create({
      data: {
        agreementId,
        agreementUnitId,
        gstRuleId: rule.id,
        milestoneKey: "BOOKING",
        title: "Booking",
        constructionStage: "Booking",
        stageOrder: 1,
        dueDate: baseDate,
        baseAmount: 1000,
      },
    });
    const firstPayment = (
      await request(accountant.cookie, "/customer-payments", {
        agreementId,
        amount: "118.00",
        receivedAt: "2026-04-02",
      })
    ).data;
    assert.equal(firstPayment.pendingGstLiability, 21.24);
    const settlements =
      "/customer-agreements/" + agreementId + "/gst-settlements";
    const settlement = (
      await request(accountant.cookie, settlements, {
        amount: "21.24",
        receivedAt: "2026-04-03",
        reference: "GST-1",
      })
    ).data;
    assert.equal(settlement.totalAllocated, 21.24);
    const proof = await db.attachment.create({
      data: {
        tenantId,
        entityType: "CustomerAgreement",
        entityId: agreementId,
        fileName: "proof",
        mimeType: "image/png",
        storageKey: "test",
      },
    });
    const declaration = (
      await request(
        accountant.cookie,
        "/customer-agreements/" + agreementId + "/gst-declaration",
        {
          method: "SIGNED_CUSTOMER_DECLARATION",
          attachmentId: proof.id,
          confirmedAt: "2026-04-04",
        },
        202,
      )
    ).data;
    assert.equal(await db.gstDeclaration.count({ where: { agreementId } }), 0);
    await request(root.cookie, "/approvals/" + declaration.id + "/approve", {});
    const saved = await db.gstDeclaration.findUniqueOrThrow({
      where: { agreementId },
    });
    assert.equal(saved.attachmentId, proof.id);
    assert.equal(saved.immutable, true);
    const vendor = await db.vendor.create({
      data: {
        tenantId,
        name: "Test supplier",
        taxTreatment: "GST_NOT_APPLICABLE",
      },
    });
    const consignment = (
      await request(accountant.cookie, "/vendor-consignments", {
        tenantId,
        projectId: p,
        vendorId: vendor.id,
        reference: "TEST",
        liabilityAmount: 100,
      })
    ).data;
    const invoiceInput = {
      consignmentId: consignment.id,
      invoiceNumber: "TEST",
      invoiceDate: "2026-12-01",
      receivedAt: "2026-12-02",
      taxTreatment: "GST_NOT_APPLICABLE",
      taxableBase: 100,
      totalAmount: 100,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
    };
    await request(root.cookie, "/vendor-invoices", invoiceInput, 403, {
      "X-Project-Id": other,
    });
    const invoice = (
      await request(accountant.cookie, "/vendor-invoices", invoiceInput)
    ).data;
    const reconciliation = (
      await request(
        accountant.cookie,
        "/vendor-invoices/" + invoice.id + "/reconcile",
        {},
        202,
      )
    ).data;
    await request(
      reviewer.cookie,
      "/approvals/" + reconciliation.id + "/approve",
      {},
      403,
    );
    await request(
      root.cookie,
      "/approvals/" + reconciliation.id + "/approve",
      {},
    );
    assert.equal(
      (await db.vendorInvoice.findUniqueOrThrow({ where: { id: invoice.id } }))
        .status,
      "RECONCILED",
    );
    const xlsx = await fetch(base + "/projects/" + p + "/close-out.xlsx", {
      headers: {
        cookie: root.cookie,
        "X-Tenant-Id": tenantId,
        "X-Project-Id": p,
      },
    });
    assert.match(xlsx.headers.get("Content-Type") || "", /spreadsheetml/);
    assert((await xlsx.arrayBuffer()).byteLength > 1000);
    const outstanding = (
      await request(site.cookie, "/stock/receipts", movement, 202)
    ).data;
    await request(root.cookie, "/admin/members/" + member.id, {
      active: true,
      grants: [...grants, { projectId: other, role: "ACCOUNTANT" }],
    });
    const reassigned = await login("SITE_MANAGER");
    await request(reassigned.cookie, "/ledger", undefined, 403);
    await request(reassigned.cookie, "/ledger", undefined, 200, {
      "X-Project-Id": other,
    });
    await request(root.cookie, "/admin/members/" + member.id, {
      active: false,
      grants,
    });
    await request(
      root.cookie,
      "/approvals/" + outstanding.id + "/approve",
      {},
      403,
    );
    await request(root.cookie, "/approvals/" + outstanding.id + "/reject", {
      comment: "Access ended",
    });
    await request(site.cookie, "/approvals", undefined, 401);
    await login("SITE_MANAGER", undefined, 403);
    const phone = "9" + String(Date.now()).slice(-9);
    await request("", "/auth/otp/send", { phone });
    assert.equal(sent.length, 0);
    const invite = secret(
      (
        await request(root.cookie, "/admin/invite", {
          name: "Phone",
          contact: phone,
          grants,
        })
      ).data.link,
    );
    const { challenge } = (
      await request("", "/auth/otp/send", { phone, invite })
    ).data;
    await request("", "/auth/otp/send", { phone, invite }, 429);
    assert.equal(sent.length, 1);
    await request(
      "",
      "/auth/otp/verify",
      { challenge, otp: "123457", invite },
      401,
    );
    const sms = await request("", "/auth/otp/verify", {
      challenge,
      otp: "123456",
      invite,
    });
    await request(
      "",
      "/auth/otp/verify",
      { challenge, otp: "123456", invite },
      401,
    );
    await request(sms.cookie, "/approvals");
    const nonce = (await request(sms.cookie, "/auth/nonce", {})).data.nonce;
    const linked = await request(sms.cookie, "/auth/google", {
      nonce,
      credential: email("linked"),
      link: true,
    });
    assert.equal(linked.data.id, sms.data.id);
    assert.equal((await login("linked")).data.id, sms.data.id);
    await request(
      linked.cookie,
      "/auth/google",
      { nonce, credential: email("linked") },
      401,
    );
    await request(linked.cookie, "/auth/logout", {});
    await request(linked.cookie, "/approvals", undefined, 401);
    await request(sms.cookie, "/approvals", undefined, 401);
    const failedPhone = "8" + phone.slice(1);
    const failedInvite = secret(
      (
        await request(root.cookie, "/admin/invite", {
          name: "Locked",
          contact: failedPhone,
          grants,
        })
      ).data.link,
    );
    const fail = (
      await request("", "/auth/otp/send", {
        phone: failedPhone,
        invite: failedInvite,
      })
    ).data;
    for (let i = 0; i < 5; i++)
      await request(
        "",
        "/auth/otp/verify",
        { challenge: fail.challenge, otp: "000000", invite: failedInvite },
        401,
      );
    await request(
      "",
      "/auth/otp/verify",
      { challenge: fail.challenge, otp: "123456", invite: failedInvite },
      429,
    );
    await request(
      "",
      "/auth/otp/send",
      { phone: failedPhone, invite: failedInvite },
      429,
    );
  },
);
