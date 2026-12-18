import { audit } from "./access";
import { createStockItem, createStockLocation } from "./stock-service";
import {
  createVendorConsignment,
  createVendorPayment,
  receiveVendorInvoice,
} from "./vendor-payment-service";
import { createCustomerGstSettlement } from "./customer-payment-service";
import { createPostingBatch } from "./prisma-repository";
import { Router, type Request } from "express";
import { PrismaClient } from "@prisma/client";
import { LedgerService } from "@ledger/engine";
import { check, digest, field, scopeFor, type Scope, type Tx } from "./access";
import { createPrismaLedgerRepository } from "./prisma-repository";
import {
  decide,
  mayDecide,
  requireAgreement,
  stockActions,
  stockInput,
  submit,
  validateStock,
} from "./review";
import { runIdempotentOperation } from "./async-operation-service";
import * as v from "./validation";

type Handler = (tx: Tx, s: Scope, req: Request) => Promise<unknown>;
const finance = ["OWNER", "ACCOUNTANT"];
const site = [...finance, "SITE_MANAGER"];
const all = [...site, "APPROVER"];
export function protectedRoutes(db: PrismaClient) {
  const r = Router();
  // Every route is explicitly registered; no unclassified request reaches the business handlers.
  function route(
    method: "get" | "post",
    path: string,
    roles: string[],
    handler?: Handler,
    validate?: Handler,
  ) {
    r[method](path, async (req, res, next) => {
      const actorId: string = res.locals.actorId;
      const tenantId = field(req.header("X-Tenant-Id"));
      const projectId = field(req.header("X-Project-Id"));
      const s = await scopeFor(db, actorId, tenantId, projectId);
      check(roles.includes(s.role));
      for (const value of [
        req.params.projectId,
        req.body?.projectId,
        req.query.projectId,
      ])
        check(value === undefined || value === projectId);
      for (const value of [req.body?.tenantId, req.query.tenantId])
        check(value === undefined || value === tenantId);
      if (validate) await validate(db, s, req);
      const key = req.header("Idempotency-Key");
      const idempotencyKey = key
        ? digest(JSON.stringify([actorId, s.role, projectId, req.path, key]))
        : "";
      if (key) req.headers["idempotency-key"] = idempotencyKey;
      res.locals.scope = s;
      if (!handler) {
        next("router");
        return;
      }
      const execute = () =>
        method === "get"
          ? handler(db, s, req)
          : db.$transaction(
              async (tx) => {
                const current = await scopeFor(
                  tx,
                  actorId,
                  tenantId,
                  projectId,
                );
                check(current.role === s.role);
                return handler(tx, s, req);
              },
              { isolationLevel: "Serializable" },
            );
      const result =
        key && method === "post"
          ? (
              await runIdempotentOperation(
                db,
                {
                  tenantId,
                  projectId,
                  actorId,
                  idempotencyKey,
                  operationType: path,
                },
                execute,
              )
            ).result
          : await execute();
      if (result && typeof result === "object" && "required" in result)
        res.status(202);
      res.json(result);
    });
  }
  function routine(
    path: string,
    roles: string[],
    write: Handler,
    validate?: Handler,
  ) {
    route("post", path, roles, async (tx, s, req) => {
      if (validate) await validate(tx, s, req);
      const result = await write(tx, s, req);
      await audit(tx, s.tenantId, s.actorId, path, s.projectId, "CREATED", {
        role: s.role,
        result,
      });
      return result;
    });
  }
  route("post", "/staging", site, async (tx, s, req) => {
    const entry = await new LedgerService(
      createPrismaLedgerRepository(tx),
    ).createStagingEntry(v.parseCreateStagingPayload(req.body));
    await tx.stagingEntry.update({
      where: { id: entry.id },
      data: { createdBy: s.actorId, creatorRole: s.role },
    });
    return entry;
  });
  route("post", "/staging/:id/submit", site, async (tx, s, req) => {
    const id = field(req.params.id);
    const changed = await tx.stagingEntry.updateMany({
      where: {
        id,
        projectId: s.projectId,
        createdBy: s.actorId,
        creatorRole: s.role,
        status: "DRAFT",
      },
      data: { status: "SUBMITTED" },
    });
    check(changed.count === 1, 409, "No matching draft");
    const entry = await tx.stagingEntry.findUniqueOrThrow({ where: { id } });
    const notes = req.body.notes ? field(req.body.notes) : undefined;
    return submit(tx, s, "Ledger entry", { ...entry, notes }, false, id);
  });
  route("get", "/approvals", all, async (tx, s) => {
    const filter =
      s.role === "OWNER"
        ? {}
        : s.role === "APPROVER"
          ? { role: "SITE_MANAGER" }
          : { submittedBy: s.actorId };
    const rows = await tx.approvalRequest.findMany({
      where: { projectId: s.projectId, ...filter },
      orderBy: { createdAt: "desc" },
    });
    return rows.map((row) => ({ ...row, canDecide: mayDecide(s, row) }));
  });
  for (const prefix of ["approvals", "staging"]) {
    for (const action of ["approve", "reject"]) {
      route(
        "post",
        "/" + prefix + "/:id/" + action,
        ["OWNER", "APPROVER"],
        async (tx, s, req) => {
          const id = field(req.params.id);
          if (prefix === "staging")
            check(
              await tx.approvalRequest.count({
                where: { id, projectId: s.projectId, kind: "Ledger entry" },
              }),
            );
          const comment =
            action === "reject" || req.body.comment
              ? field(req.body.comment)
              : undefined;
          return decide(
            tx,
            s,
            id,
            action === "approve",
            comment,
            req.body.postingBatchId
              ? field(req.body.postingBatchId)
              : undefined,
          );
        },
      );
    }
  }
  route("get", "/ledger", finance, async (tx, s) => {
    const entries = await tx.ledgerEntry.findMany({
      where: { projectId: s.projectId },
      orderBy: { entryDate: "desc" },
    });
    const reversed = new Set(entries.map((e) => e.reversalOf));
    return entries.map((entry) => ({
      ...entry,
      status: "APPROVED",
      reversed: reversed.has(entry.id),
    }));
  });
  route("post", "/ledger/:id/reverse", finance, async (tx, s, req) => {
    const id = field(req.params.id);
    const row = await tx.ledgerEntry.findFirst({
      where: { id, projectId: s.projectId, reversalOf: null },
    });
    check(
      row && !(await tx.ledgerEntry.count({ where: { reversalOf: id } })),
      409,
      "Entry unavailable or reversed",
    );
    return submit(
      tx,
      s,
      "Ledger reversal",
      {
        id,
        reason: field(req.body.reason),
        vendorName: row.vendorName,
        amount: row.amount,
        entryType: row.entryType,
      },
      true,
    );
  });
  for (const action of stockActions) {
    route("post", "/stock/" + action, site, async (tx, s, req) => {
      const input = stockInput(action, req.body, s.actorId);
      await validateStock(tx, s, input);
      const payload = { ...input, approvedBy: undefined };
      return submit(tx, s, action, payload, action !== "receipts");
    });
  }
  route(
    "get",
    "/projects/:projectId/stock/:stockItemId/locations/:locationId/balance",
    site,
    undefined,
    async (tx, s, req) =>
      validateStock(tx, s, {
        stockItemId: field(req.params.stockItemId),
        locationId: field(req.params.locationId),
      }),
  );
  routine("/stock/items", ["OWNER"], (tx, _s, req) =>
    createStockItem(tx, v.parseStockItemBody(req.body)),
  );
  routine("/stock/locations", finance, (tx, _s, req) =>
    createStockLocation(tx, v.parseStockLocationBody(req.body)),
  );
  route(
    "post",
    "/vendor-invoices/:invoiceId/reconcile",
    finance,
    async (tx, s, req) => {
      const invoiceId = v.parseVendorInvoiceId(req.params);
      const invoice = await tx.vendorInvoice.findFirst({
        where: {
          id: invoiceId,
          tenantId: s.tenantId,
          consignment: { projectId: s.projectId, tenantId: s.tenantId },
        },
      });
      check(invoice);
      return submit(
        tx,
        s,
        "Invoice reconciliation",
        {
          invoiceId,
          invoiceNumber: invoice.invoiceNumber,
          totalAmount: invoice.totalAmount,
        },
        true,
      );
    },
  );
  routine(
    "/vendor-invoices",
    finance,
    (tx, _s, req) =>
      receiveVendorInvoice(tx, v.parseVendorInvoiceBody(req.body)),
    async (tx, s, req) => {
      const input = v.parseVendorInvoiceBody(req.body);
      check(
        await tx.vendorConsignment.count({
          where: {
            id: input.consignmentId,
            tenantId: s.tenantId,
            projectId: s.projectId,
            vendor: { tenantId: s.tenantId },
          },
        }),
      );
    },
  );
  const vendor: Handler = async (tx, s, req) => {
    check(
      await tx.vendor.count({
        where: {
          tenantId: s.tenantId,
          id: field(req.params.vendorId ?? req.body.vendorId),
        },
      }),
    );
  };
  routine(
    "/vendor-consignments",
    finance,
    (tx, _s, req) =>
      createVendorConsignment(tx, v.parseVendorConsignmentBody(req.body)),
    vendor,
  );
  routine(
    "/vendor-payments",
    finance,
    (tx, _s, req) =>
      createVendorPayment(tx, v.parseVendorPaymentBody(req.body)),
    vendor,
  );
  route(
    "get",
    "/projects/:projectId/vendors/:vendorId/balance",
    finance,
    undefined,
    vendor,
  );
  const agreement: Handler = (tx, s, req) =>
    requireAgreement(tx, s, String(req.params.agreementId));
  route(
    "get",
    "/customer-agreements/:agreementId/balance",
    finance,
    undefined,
    agreement,
  );
  routine(
    "/customer-agreements/:agreementId/gst-settlements",
    finance,
    (tx, s, req) =>
      createCustomerGstSettlement(tx, {
        ...v.parseCustomerGstSettlementBody(req.body),
        tenantId: s.tenantId,
        agreementId: String(req.params.agreementId),
      }),
    agreement,
  );
  route(
    "post",
    "/customer-agreements/:agreementId/gst-declaration",
    finance,
    async (tx, s, req) => {
      const input = v.parseGstDeclarationBody(req.body);
      const agreementId = field(req.params.agreementId);
      await requireAgreement(tx, s, agreementId);
      if (input.attachmentId)
        check(
          await tx.attachment.count({
            where: {
              id: input.attachmentId,
              tenantId: s.tenantId,
              entityId: agreementId,
            },
          }),
        );
      return submit(tx, s, "GST declaration", { ...input, agreementId }, true);
    },
  );
  route("post", "/customer-payments", finance, async (tx, s, req) => {
    const input = v.parseCustomerPaymentBody(req.body);
    await requireAgreement(tx, s, input.agreementId);
    const manual = Boolean(input.manualAllocations?.length);
    return submit(
      tx,
      s,
      manual ? "Manual payment" : "Customer receipt",
      input,
      manual,
    );
  });
  routine(
    "/projects/:projectId/posting-batches",
    ["OWNER", "APPROVER"],
    (tx, s, req) =>
      createPostingBatch(
        tx,
        s.projectId,
        v.parseCreatePostingBatchBody(req.body).label,
      ),
  );
  for (const path of ["profit-loss", "close-out.xlsx", "tally.xml"])
    route("get", "/projects/:projectId/" + path, finance);
  route("get", "/operations/:id", all, undefined, async (tx, s, req) => {
    check(
      await tx.asyncOperation.count({
        where: {
          id: field(req.params.id),
          tenantId: s.tenantId,
          actorId: s.actorId,
          projectId: s.projectId,
        },
      }),
    );
  });
  r.use((_req, res) => {
    res.status(404).json({ error: "Route not found" });
  });
  return r;
}
