import type { CostType, LedgerType, StagingEntry } from "@ledger/engine";
import { ValidationError } from "./http-errors";

const LEDGER_TYPES: LedgerType[] = ["EXPENSE", "INCOME"];
const COST_TYPES: CostType[] = ["LABOR", "MATERIAL", "OTHER"];

function asRecord(value: unknown, context: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new ValidationError(`${context} must be an object`);
  }

  return value as Record<string, unknown>;
}

function asRequiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ValidationError(`${field} is required`);
  }

  return value.trim();
}

function asOptionalString(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }

  if (typeof value !== "string") {
    throw new ValidationError("Optional string field must be a string");
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asAmount(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new ValidationError("amount must be a positive number");
  }

  return value;
}

function asDate(value: unknown, field: string): Date {
  const raw = asRequiredString(value, field);
  const parsed = new Date(raw);

  if (Number.isNaN(parsed.valueOf())) {
    throw new ValidationError(`${field} must be a valid date string`);
  }

  return parsed;
}

function asLedgerType(value: unknown): LedgerType {
  const raw = asRequiredString(value, "entryType");
  if (!LEDGER_TYPES.includes(raw as LedgerType)) {
    throw new ValidationError(
      `entryType must be one of: ${LEDGER_TYPES.join(", ")}`,
    );
  }

  return raw as LedgerType;
}

function asCostType(value: unknown): CostType {
  const raw = asRequiredString(value, "costType");
  if (!COST_TYPES.includes(raw as CostType)) {
    throw new ValidationError(
      `costType must be one of: ${COST_TYPES.join(", ")}`,
    );
  }

  return raw as CostType;
}

export function parseProjectId(params: unknown): string {
  const parsedParams = asRecord(params, "params");
  return asRequiredString(parsedParams.projectId, "projectId");
}

export function parseEntryId(params: unknown): string {
  const parsedParams = asRecord(params, "params");
  return asRequiredString(parsedParams.id, "id");
}

export function parseCreateStagingPayload(
  body: unknown,
): Omit<StagingEntry, "id" | "status"> {
  const parsedBody = asRecord(body, "body");
  const entryType = asLedgerType(parsedBody.entryType);
  const providedCostType = parsedBody.costType;

  const costType =
    providedCostType === undefined || providedCostType === null
      ? "OTHER"
      : asCostType(providedCostType);

  return {
    projectId: asRequiredString(parsedBody.projectId, "projectId"),
    partyId: asRequiredString(parsedBody.partyId, "partyId"),
    vendorName:
      asOptionalString(parsedBody.vendorName) ??
      asRequiredString(parsedBody.partyId, "partyId"),
    ledgerCategoryId: asRequiredString(
      parsedBody.ledgerCategoryId,
      "ledgerCategoryId",
    ),
    entryType,
    costType,
    amount: asAmount(parsedBody.amount),
    entryDate: asDate(parsedBody.entryDate, "entryDate"),
  };
}

export function parseApproveBody(body: unknown): { postingBatchId: string } {
  const parsedBody = asRecord(body, "body");
  return {
    postingBatchId: asRequiredString(
      parsedBody.postingBatchId,
      "postingBatchId",
    ),
  };
}

export function parseCreatePostingBatchBody(body: unknown): { label?: string } {
  if (body === undefined || body === null) {
    return {};
  }

  const parsedBody = asRecord(body, "body");
  const label = asOptionalString(parsedBody.label);
  return label ? { label } : {};
}

export type CustomerPaymentRequest = {
  agreementId: string;
  amount: string;
  receivedAt: Date;
  reference: string | null;
  manualAllocations?: { milestoneId: string; amount: string }[];
  overrideReason?: string;
};

export type GstDeclarationRequest = {
  method: string;
  attachmentId: string | null;
  confirmedAt: Date;
};

export type CustomerGstSettlementRequest = {
  amount: string;
  receivedAt: Date;
  reference: string | null;
};

export function parseCustomerGstSettlementBody(
  body: unknown,
): CustomerGstSettlementRequest {
  const parsedBody = asRecord(body, "body");
  return {
    amount: asMoneyString(parsedBody.amount, "amount"),
    receivedAt: parsedBody.receivedAt
      ? asDate(parsedBody.receivedAt, "receivedAt")
      : new Date(),
    reference: asOptionalString(parsedBody.reference),
  };
}

export function parseGstDeclarationBody(body: unknown): GstDeclarationRequest {
  const parsedBody = asRecord(body, "body");
  return {
    method: asRequiredString(parsedBody.method, "method"),
    attachmentId: asOptionalString(parsedBody.attachmentId),
    confirmedAt: parsedBody.confirmedAt
      ? asDate(parsedBody.confirmedAt, "confirmedAt")
      : new Date(),
  };
}

export function parseCustomerPaymentBody(
  body: unknown,
): CustomerPaymentRequest {
  const parsedBody = asRecord(body, "body");
  const amount = parsedBody.amount;
  if (
    !(
      (typeof amount === "string" &&
        Number(amount) > 0 &&
        /^\d+(\.\d{1,2})?$/.test(amount)) ||
      (typeof amount === "number" && Number.isFinite(amount) && amount > 0)
    )
  ) {
    throw new ValidationError("amount must be a positive monetary value");
  }

  const rawManual = parsedBody.manualAllocations;
  let manualAllocations: { milestoneId: string; amount: string }[] | undefined;
  if (rawManual !== undefined) {
    if (!Array.isArray(rawManual)) {
      throw new ValidationError("manualAllocations must be an array");
    }

    manualAllocations = rawManual.map((item) => {
      const allocation = asRecord(item, "manual allocation");
      const allocationAmount = allocation.amount;
      if (
        !(
          (typeof allocationAmount === "string" &&
            Number(allocationAmount) > 0 &&
            /^\d+(\.\d{1,2})?$/.test(allocationAmount)) ||
          (typeof allocationAmount === "number" &&
            Number.isFinite(allocationAmount) &&
            allocationAmount > 0)
        )
      ) {
        throw new ValidationError(
          "manual allocation amount must be a positive monetary value",
        );
      }

      return {
        milestoneId: asRequiredString(allocation.milestoneId, "milestoneId"),
        amount: String(allocationAmount),
      };
    });
  }

  const overrideReason = asOptionalString(parsedBody.overrideReason);
  if (manualAllocations && manualAllocations.length > 0 && !overrideReason) {
    throw new ValidationError(
      "overrideReason is required when manualAllocations are provided",
    );
  }

  return {
    agreementId: asRequiredString(parsedBody.agreementId, "agreementId"),
    amount: String(amount),
    receivedAt: parsedBody.receivedAt
      ? asDate(parsedBody.receivedAt, "receivedAt")
      : new Date(),
    reference: asOptionalString(parsedBody.reference),
    manualAllocations,
    overrideReason: overrideReason ?? undefined,
  };
}

function asMoneyString(
  value: unknown,
  field: string,
  allowZero = false,
): string {
  if (
    !(
      (typeof value === "string" &&
        (allowZero || Number(value) > 0) &&
        /^\d+(\.\d{1,2})?$/.test(value)) ||
      (typeof value === "number" &&
        Number.isFinite(value) &&
        (allowZero ? value >= 0 : value > 0))
    )
  ) {
    throw new ValidationError(`${field} must be a positive monetary value`);
  }

  return String(value);
}

const TAX_TREATMENTS = [
  "GST_APPLICABLE",
  "GST_NOT_APPLICABLE",
  "GST_PENDING",
] as const;

export type VendorConsignmentRequest = {
  tenantId: string;
  projectId: string;
  vendorId: string;
  reference: string;
  receivedAt: Date;
  liabilityAmount: string;
};

export function parseVendorConsignmentBody(
  body: unknown,
): VendorConsignmentRequest {
  const parsedBody = asRecord(body, "body");
  return {
    tenantId: asRequiredString(parsedBody.tenantId, "tenantId"),
    projectId: asRequiredString(parsedBody.projectId, "projectId"),
    vendorId: asRequiredString(parsedBody.vendorId, "vendorId"),
    reference: asRequiredString(parsedBody.reference, "reference"),
    receivedAt: parsedBody.receivedAt
      ? asDate(parsedBody.receivedAt, "receivedAt")
      : new Date(),
    liabilityAmount: asMoneyString(
      parsedBody.liabilityAmount,
      "liabilityAmount",
    ),
  };
}

export type VendorInvoiceRequest = {
  consignmentId: string;
  invoiceNumber: string;
  invoiceDate: Date;
  receivedAt: Date;
  taxTreatment: (typeof TAX_TREATMENTS)[number];
  taxableBase: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  totalAmount: string;
};

export function parseVendorInvoiceBody(body: unknown): VendorInvoiceRequest {
  const parsedBody = asRecord(body, "body");
  const taxTreatment = asRequiredString(
    parsedBody.taxTreatment,
    "taxTreatment",
  );
  if (
    !TAX_TREATMENTS.includes(
      taxTreatment as VendorInvoiceRequest["taxTreatment"],
    )
  ) {
    throw new ValidationError(
      `taxTreatment must be one of: ${TAX_TREATMENTS.join(", ")}`,
    );
  }

  return {
    consignmentId: asRequiredString(parsedBody.consignmentId, "consignmentId"),
    invoiceNumber: asRequiredString(parsedBody.invoiceNumber, "invoiceNumber"),
    invoiceDate: asDate(parsedBody.invoiceDate, "invoiceDate"),
    receivedAt: asDate(parsedBody.receivedAt, "receivedAt"),
    taxTreatment: taxTreatment as VendorInvoiceRequest["taxTreatment"],
    taxableBase: asMoneyString(parsedBody.taxableBase, "taxableBase"),
    cgstAmount: asMoneyString(parsedBody.cgstAmount, "cgstAmount", true),
    sgstAmount: asMoneyString(parsedBody.sgstAmount, "sgstAmount", true),
    igstAmount: asMoneyString(parsedBody.igstAmount, "igstAmount", true),
    totalAmount: asMoneyString(parsedBody.totalAmount, "totalAmount"),
  };
}

export function parseVendorInvoiceId(params: unknown): string {
  const parsedParams = asRecord(params, "params");
  return asRequiredString(parsedParams.invoiceId, "invoiceId");
}

export type VendorPaymentRequest = {
  tenantId: string;
  projectId: string;
  vendorId: string;
  paidAt: Date;
  amount: string;
  reference: string | null;
};

export function parseVendorPaymentBody(body: unknown): VendorPaymentRequest {
  const parsedBody = asRecord(body, "body");
  return {
    tenantId: asRequiredString(parsedBody.tenantId, "tenantId"),
    projectId: asRequiredString(parsedBody.projectId, "projectId"),
    vendorId: asRequiredString(parsedBody.vendorId, "vendorId"),
    paidAt: parsedBody.paidAt
      ? asDate(parsedBody.paidAt, "paidAt")
      : new Date(),
    amount: asMoneyString(parsedBody.amount, "amount"),
    reference: asOptionalString(parsedBody.reference),
  };
}

export type StockItemRequest = {
  tenantId: string;
  sku: string;
  name: string;
  unitOfMeasure: string;
};

export function parseStockItemBody(body: unknown): StockItemRequest {
  const parsedBody = asRecord(body, "body");
  return {
    tenantId: asRequiredString(parsedBody.tenantId, "tenantId"),
    sku: asRequiredString(parsedBody.sku, "sku"),
    name: asRequiredString(parsedBody.name, "name"),
    unitOfMeasure: asRequiredString(parsedBody.unitOfMeasure, "unitOfMeasure"),
  };
}

export type StockLocationRequest = {
  projectId: string;
  name: string;
};

export function parseStockLocationBody(body: unknown): StockLocationRequest {
  const parsedBody = asRecord(body, "body");
  return {
    projectId: asRequiredString(parsedBody.projectId, "projectId"),
    name: asRequiredString(parsedBody.name, "name"),
  };
}

function asQuantityString(value: unknown, field: string): string {
  if (
    !(
      (typeof value === "string" &&
        Number(value) > 0 &&
        /^\d+(\.\d{1,3})?$/.test(value)) ||
      (typeof value === "number" && Number.isFinite(value) && value > 0)
    )
  ) {
    throw new ValidationError(`${field} must be a positive quantity`);
  }
  return String(value);
}

export type StockReceiptRequest = {
  tenantId: string;
  projectId: string;
  stockItemId: string;
  locationId: string;
  consignmentId: string | null;
  receivedAt: Date;
  quantity: string;
  unitCost: string;
  reference: string | null;
};

export function parseStockReceiptBody(body: unknown): StockReceiptRequest {
  const parsedBody = asRecord(body, "body");
  return {
    tenantId: asRequiredString(parsedBody.tenantId, "tenantId"),
    projectId: asRequiredString(parsedBody.projectId, "projectId"),
    stockItemId: asRequiredString(parsedBody.stockItemId, "stockItemId"),
    locationId: asRequiredString(parsedBody.locationId, "locationId"),
    consignmentId: asOptionalString(parsedBody.consignmentId),
    receivedAt: parsedBody.receivedAt
      ? asDate(parsedBody.receivedAt, "receivedAt")
      : new Date(),
    quantity: asQuantityString(parsedBody.quantity, "quantity"),
    unitCost: asMoneyString(parsedBody.unitCost, "unitCost", true),
    reference: asOptionalString(parsedBody.reference),
  };
}

export type StockConsumptionRequest = {
  projectId: string;
  stockItemId: string;
  locationId: string;
  occurredAt: Date;
  quantity: string;
  approvedBy: string;
  reference: string | null;
};

export function parseStockConsumptionBody(
  body: unknown,
): StockConsumptionRequest {
  const parsedBody = asRecord(body, "body");
  return {
    projectId: asRequiredString(parsedBody.projectId, "projectId"),
    stockItemId: asRequiredString(parsedBody.stockItemId, "stockItemId"),
    locationId: asRequiredString(parsedBody.locationId, "locationId"),
    occurredAt: parsedBody.occurredAt
      ? asDate(parsedBody.occurredAt, "occurredAt")
      : new Date(),
    quantity: asQuantityString(parsedBody.quantity, "quantity"),
    approvedBy: asRequiredString(parsedBody.approvedBy, "approvedBy"),
    reference: asOptionalString(parsedBody.reference),
  };
}

export type StockTransferRequest = StockConsumptionRequest & {
  destinationLocationId: string;
};

export function parseStockTransferBody(body: unknown): StockTransferRequest {
  const parsedBody = asRecord(body, "body");
  return {
    ...parseStockConsumptionBody(body),
    destinationLocationId: asRequiredString(
      parsedBody.destinationLocationId,
      "destinationLocationId",
    ),
  };
}

export function parseStockAdjustmentBody(
  body: unknown,
): StockConsumptionRequest & {
  direction: "INCREASE" | "DECREASE";
  unitCost?: string;
} {
  const parsedBody = asRecord(body, "body");
  const direction = asRequiredString(parsedBody.direction, "direction");
  if (direction !== "INCREASE" && direction !== "DECREASE") {
    throw new ValidationError("direction must be INCREASE or DECREASE");
  }
  return {
    ...parseStockConsumptionBody(body),
    direction,
    unitCost:
      parsedBody.unitCost === undefined
        ? undefined
        : asMoneyString(parsedBody.unitCost, "unitCost", true),
  };
}
