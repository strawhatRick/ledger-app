import { LedgerService } from "@ledger/engine";
import type { ApprovalRequest } from "@prisma/client";
import {
  audit,
  check,
  field,
  json,
  scopeFor,
  type Scope,
  type Tx,
} from "./access";
import {
  createPostingBatch,
  createPrismaLedgerRepository,
} from "./prisma-repository";
import * as stock from "./stock-service";
import * as v from "./validation";
import { reconcileVendorInvoice } from "./vendor-payment-service";
import {
  createCustomerPayment,
  createGstDeclaration,
} from "./customer-payment-service";

export const stockActions = [
  "receipts",
  "consumptions",
  "adjustments",
  "wastage",
  "returns",
  "transfers",
] as const;
type StockAction = (typeof stockActions)[number];
export function stockInput(
  kind: StockAction,
  body: object,
  approvedBy: string,
) {
  const data = { ...body, approvedBy };
  switch (kind) {
    case "receipts":
      return v.parseStockReceiptBody(data);
    case "transfers":
      return v.parseStockTransferBody(data);
    case "adjustments":
      return v.parseStockAdjustmentBody(data);
    default:
      return v.parseStockConsumptionBody(data);
  }
}
export async function validateStock(
  tx: Tx,
  s: Scope,
  input: {
    stockItemId: string;
    locationId: string;
    destinationLocationId?: string;
    consignmentId?: string | null;
  },
) {
  const { projectId, tenantId } = s;
  check(
    await tx.stockItem.count({ where: { id: input.stockItemId, tenantId } }),
  );
  check(
    await tx.stockLocation.count({
      where: { id: input.locationId, projectId },
    }),
  );
  if (input.destinationLocationId)
    check(
      await tx.stockLocation.count({
        where: { id: input.destinationLocationId, projectId },
      }),
    );
  if (input.consignmentId)
    check(
      await tx.vendorConsignment.count({
        where: { id: input.consignmentId, projectId, tenantId },
      }),
    );
}
export async function requireAgreement(tx: Tx, s: Scope, agreementId: string) {
  check(
    await tx.customerAgreement.count({
      where: {
        id: agreementId,
        tenantId: s.tenantId,
        projectId: s.projectId,
        customer: { tenantId: s.tenantId },
      },
    }),
  );
}
export async function apply(
  tx: Tx,
  s: Scope,
  kind: string,
  payload: unknown,
  postingBatchId?: string,
): Promise<unknown> {
  const { tenantId, projectId, actorId } = s;
  const data = {
    ...(payload as Record<string, unknown>),
    projectId,
    tenantId,
    approvedBy: actorId,
  };
  if (stockActions.some((action) => action === kind))
    await validateStock(tx, s, stockInput(kind as StockAction, data, actorId));
  switch (kind) {
    case "receipts":
      return stock.receiveStock(tx, v.parseStockReceiptBody(data));
    case "consumptions":
      return stock.consumeStock(tx, v.parseStockConsumptionBody(data));
    case "adjustments":
      return stock.adjustStock(tx, v.parseStockAdjustmentBody(data));
    case "transfers":
      return stock.transferStock(tx, v.parseStockTransferBody(data));
    case "wastage":
      return stock.wasteStock(tx, v.parseStockConsumptionBody(data));
    case "returns":
      return stock.returnStock(tx, v.parseStockConsumptionBody(data));
    case "Customer receipt":
    case "Manual payment": {
      const input = v.parseCustomerPaymentBody(data);
      await requireAgreement(tx, s, input.agreementId);
      return createCustomerPayment(tx, input);
    }
    case "GST declaration": {
      const agreementId = field(
        (payload as { agreementId: string }).agreementId,
      );
      await requireAgreement(tx, s, agreementId);
      return createGstDeclaration(tx, {
        tenantId,
        agreementId,
        ...v.parseGstDeclarationBody(data),
      });
    }
    case "Invoice reconciliation": {
      const invoiceId = field((payload as { invoiceId: string }).invoiceId);
      check(
        await tx.vendorInvoice.count({
          where: {
            id: invoiceId,
            tenantId,
            consignment: { projectId, tenantId },
          },
        }),
      );
      return reconcileVendorInvoice(tx, { tenantId, invoiceId });
    }
    case "Ledger entry": {
      const id = field((payload as { id: string }).id);
      check(
        await tx.stagingEntry.count({
          where: { projectId, id, status: "SUBMITTED" },
        }),
      );
      if (postingBatchId)
        check(
          await tx.postingBatch.count({
            where: { projectId, id: postingBatchId },
          }),
          422,
          "Posting batch project mismatch",
        );
      const batchId =
        postingBatchId ??
        (await createPostingBatch(tx, projectId, "Approved entry")).id;
      await new LedgerService(createPrismaLedgerRepository(tx)).approveEntry(
        id,
        batchId,
      );
      return { status: "APPROVED", postingBatchId: batchId };
    }
    case "Ledger reversal": {
      const id = field((payload as { id: string }).id);
      const original = await tx.ledgerEntry.findFirst({
        where: { id, projectId, reversalOf: null },
      });
      check(original && original.amount > 0, 409, "Cannot reverse this entry");
      const batch = await createPostingBatch(tx, projectId, "Reversal " + id);
      return tx.ledgerEntry.create({
        data: {
          ...original,
          id: crypto.randomUUID(),
          reversalOf: id,
          amount: -original.amount,
          entryDate: new Date(),
          postingBatchId: batch.id,
        },
      });
    }
    default:
      throw Error("Unknown review action");
  }
}
export async function submit(
  tx: Tx,
  s: Scope,
  kind: string,
  payload: unknown,
  review: boolean,
  id?: string,
) {
  const { tenantId, actorId, projectId, role, name } = s;
  check(role !== "APPROVER");
  const pending = role === "SITE_MANAGER" || (role === "ACCOUNTANT" && review);
  if (!pending) {
    const result = await apply(tx, s, kind, json(payload));
    await audit(tx, tenantId, actorId, kind, id ?? projectId, "POSTED", {
      projectId,
      role,
      payload,
      result,
    });
    return result;
  }
  const row = await tx.approvalRequest.create({
    data: {
      id,
      projectId,
      kind,
      payload: json(payload),
      submittedBy: actorId,
      submitterName: name,
      role,
    },
  });
  await audit(tx, tenantId, actorId, "Approval", row.id, "SUBMITTED", {
    projectId,
    kind,
    role,
  });
  return {
    status: "SUBMITTED",
    id: row.id,
    required: role === "SITE_MANAGER" ? "Owner or Approver" : "Owner",
  };
}
export function mayDecide(s: Scope, row: ApprovalRequest) {
  return (
    row.projectId === s.projectId &&
    row.status === "SUBMITTED" &&
    row.submittedBy !== s.actorId &&
    (s.role === "OWNER" ||
      (s.role === "APPROVER" && row.role === "SITE_MANAGER"))
  );
}
export async function decide(
  tx: Tx,
  s: Scope,
  id: string,
  approve: boolean,
  comment?: string,
  postingBatchId?: string,
) {
  const { projectId, tenantId, actorId } = s;
  const row = await tx.approvalRequest.findFirst({ where: { projectId, id } });
  check(row, 404, "Request not found");
  check(row.status === "SUBMITTED", 409, "Request already decided");
  check(mayDecide(s, row));
  if (approve) {
    const creator = await scopeFor(tx, row.submittedBy, tenantId, projectId);
    check(
      creator.role === row.role,
      409,
      "Submitter access changed. Reject and request resubmission.",
    );
  }
  const status = approve ? "APPROVED" : "REJECTED";
  const changed = await tx.approvalRequest.updateMany({
    where: { id, projectId, status: "SUBMITTED" },
    data: { status, decidedAt: new Date(), decidedBy: actorId, comment },
  });
  check(changed.count === 1, 409, "Request already decided");
  let result: unknown;
  if (approve)
    result = await apply(tx, s, row.kind, row.payload, postingBatchId);
  else if (row.kind === "Ledger entry")
    await tx.stagingEntry.update({
      where: { id, projectId, status: "SUBMITTED" },
      data: { status },
    });
  await audit(tx, tenantId, actorId, "Approval", id, status, {
    projectId,
    kind: row.kind,
    submittedBy: row.submittedBy,
    comment,
    result,
  });
  return {
    status,
    result,
    ...(row.kind === "Ledger entry" && approve ? (result as object) : {}),
  };
}
