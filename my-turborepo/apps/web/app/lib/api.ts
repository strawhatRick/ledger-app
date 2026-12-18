import type {
  CostType,
  EntryType,
  ProfitLossResult,
  StagingEntry,
} from "./types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000";

export function selectWorkspace(tenantId: string, projectId: string) {
  sessionStorage.setItem("cf-scope", JSON.stringify({ tenantId, projectId }));
}
export function selectedWorkspace(): { tenantId?: string; projectId?: string } {
  return JSON.parse(sessionStorage.getItem("cf-scope") || "{}");
}
function scopeHeaders(): Record<string, string> {
  const { tenantId, projectId } = selectedWorkspace();
  return {
    "X-ConstructFin": "1",
    "X-Tenant-Id": tenantId || "",
    "X-Project-Id": projectId || "",
  };
}
function expired(response: Response) {
  if (response.status === 401 && !location.pathname.startsWith("/login"))
    location.replace("/login");
}
export async function requestJson<T>(
  path: string,
  method: "GET" | "POST",
  body?: unknown,
  options?: { idempotencyKey?: string; tenantId?: string },
): Promise<T> {
  const headers = scopeHeaders();
  if (method === "POST" && body === undefined) body = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (options?.idempotencyKey) {
    headers["Idempotency-Key"] = options.idempotencyKey;
  }
  if (options?.tenantId) headers["X-Tenant-Id"] = options.tenantId;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    credentials: "include",
    cache: "no-store",
    headers: Object.keys(headers).length > 0 ? headers : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  expired(response);
  const text = await response.text();
  const payload = text ? (JSON.parse(text) as unknown) : null;

  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "error" in payload
        ? String(payload.error)
        : "Request failed";
    throw new Error(message);
  }

  return payload as T;
}

export type RequestOptions = {
  idempotencyKey?: string;
  tenantId?: string;
};

export type CustomerAgreementBalance = {
  agreementId: string;
  totalContractValue: number;
  totalReceived: number;
  pendingGstLiability: number;
  pendingGstInvoiceCount: number;
  milestones: Array<{
    milestoneId: string;
    milestoneKey: string;
    title: string;
    constructionStage: string;
    dueDate: string;
    baseAmount: number;
    paidBase: number;
    baseOutstanding: number;
    gstRecorded: number;
    status: string;
  }>;
};

export type CustomerPaymentResult = {
  paymentId: string;
  invoiceId: string;
  invoiceNumber: string;
  status: "GENERATED" | "GST_LIABILITY_PENDING";
  gstLiabilityPending: boolean;
  pendingGstLiability: number;
  totalAllocated: number;
  remainingPayment: number;
};

export async function getCustomerAgreementBalance(agreementId: string) {
  return requestJson<CustomerAgreementBalance>(
    `/customer-agreements/${encodeURIComponent(agreementId)}/balance`,
    "GET",
  );
}

export async function createCustomerPayment(
  input: {
    agreementId: string;
    amount: string | number;
    receivedAt?: string;
    reference?: string;
    manualAllocations?: Array<{ milestoneId: string; amount: string | number }>;
    overrideReason?: string;
  },
  options?: RequestOptions,
) {
  return requestJson<CustomerPaymentResult>(
    "/customer-payments",
    "POST",
    input,
    options,
  );
}

export async function createVendorPayment(
  input: {
    tenantId: string;
    projectId: string;
    vendorId: string;
    amount: string | number;
    paidAt?: string;
    reference?: string;
  },
  options?: RequestOptions,
) {
  return requestJson<{ paymentId: string; totalAllocated: number }>(
    "/vendor-payments",
    "POST",
    input,
    options,
  );
}

export type VendorBalance = {
  tenantId: string;
  projectId: string;
  vendorId: string;
  totalLiability: number;
  totalPaid: number;
  totalOutstanding: number;
  totalUnbilledPaid: number;
  consignments: Array<{
    consignmentId: string;
    reference: string;
    receivedAt: string;
    liabilityAmount: number;
    paidAmount: number;
    outstandingAmount: number;
    invoiceReceived: boolean;
    unbilledPaidAmount: number;
    status: string;
  }>;
};

export async function createVendorConsignment(
  input: {
    tenantId: string;
    projectId: string;
    vendorId: string;
    reference: string;
    receivedAt?: string;
    liabilityAmount: string | number;
  },
  options?: RequestOptions,
) {
  return requestJson<{ id: string }>(
    "/vendor-consignments",
    "POST",
    input,
    options,
  );
}

export async function receiveVendorInvoice(
  input: {
    consignmentId: string;
    invoiceNumber: string;
    invoiceDate: string;
    receivedAt: string;
    taxTreatment: "GST_APPLICABLE" | "GST_NOT_APPLICABLE" | "GST_PENDING";
    taxableBase: string | number;
    cgstAmount: string | number;
    sgstAmount: string | number;
    igstAmount: string | number;
    totalAmount: string | number;
  },
  options?: RequestOptions,
) {
  return requestJson<{ id: string }>(
    "/vendor-invoices",
    "POST",
    input,
    options,
  );
}

export async function getVendorBalance(
  tenantId: string,
  projectId: string,
  vendorId: string,
) {
  return requestJson<VendorBalance>(
    `/projects/${encodeURIComponent(projectId)}/vendors/${encodeURIComponent(vendorId)}/balance?tenantId=${encodeURIComponent(tenantId)}`,
    "GET",
  );
}

export async function createStockReceipt(
  input: {
    tenantId: string;
    projectId: string;
    stockItemId: string;
    locationId: string;
    consignmentId?: string;
    quantity: string | number;
    unitCost: string | number;
    receivedAt?: string;
    reference?: string;
  },
  options?: RequestOptions,
) {
  return requestJson<{ layer: { id: string }; movement: { id: string } }>(
    "/stock/receipts",
    "POST",
    input,
    options,
  );
}

export type StockMutationInput = {
  projectId: string;
  stockItemId: string;
  locationId: string;
  quantity: string | number;
  occurredAt?: string;
  reference?: string;
};

export async function createStockItem(
  input: { tenantId: string; sku: string; name: string; unitOfMeasure: string },
  options?: RequestOptions,
) {
  return requestJson<{ id: string }>("/stock/items", "POST", input, options);
}

export async function createStockLocation(
  input: { projectId: string; name: string },
  options?: RequestOptions,
) {
  return requestJson<{ id: string }>(
    "/stock/locations",
    "POST",
    input,
    options,
  );
}

export async function consumeStock(
  input: StockMutationInput,
  options?: RequestOptions,
) {
  return requestJson<{ movement: { id: string; totalCost: string } }>(
    "/stock/consumptions",
    "POST",
    input,
    options,
  );
}

export async function transferStock(
  input: StockMutationInput & { destinationLocationId: string },
  options?: RequestOptions,
) {
  return requestJson<{ destinationMovement: { id: string } }>(
    "/stock/transfers",
    "POST",
    input,
    options,
  );
}

export async function returnStock(
  input: StockMutationInput,
  options?: RequestOptions,
) {
  return requestJson<{ movement: { id: string } }>(
    "/stock/returns",
    "POST",
    input,
    options,
  );
}

export async function wasteStock(
  input: StockMutationInput,
  options?: RequestOptions,
) {
  return requestJson<{ movement: { id: string } }>(
    "/stock/wastage",
    "POST",
    input,
    options,
  );
}

export async function adjustStock(
  input: StockMutationInput & {
    direction: "INCREASE" | "DECREASE";
    unitCost?: string | number;
  },
  options?: RequestOptions,
) {
  return requestJson<{ movement: { id: string } }>(
    "/stock/adjustments",
    "POST",
    input,
    options,
  );
}

export async function getStockBalance(
  projectId: string,
  stockItemId: string,
  locationId: string,
) {
  return requestJson<{
    quantity: number;
    layers: Array<{
      id: string;
      receivedAt: string;
      quantityRemaining: number;
      unitCost: number;
    }>;
  }>(
    `/projects/${encodeURIComponent(projectId)}/stock/${encodeURIComponent(stockItemId)}/locations/${encodeURIComponent(locationId)}/balance`,
    "GET",
  );
}

export async function downloadExport(
  path: string,
  options?: RequestOptions,
): Promise<Blob> {
  const headers = scopeHeaders();
  if (options?.idempotencyKey)
    headers["Idempotency-Key"] = options.idempotencyKey;
  if (options?.tenantId) headers["X-Tenant-Id"] = options.tenantId;
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers,
    credentials: "include",
    cache: "no-store",
  });
  expired(response);
  if (!response.ok) throw new Error(`Export failed (${response.status})`);
  return response.blob();
}

export type CreateEntryInput = {
  notes?: string;
  projectId: string;
  partyId: string;
  vendorName: string;
  ledgerCategoryId: string;
  entryType: EntryType;
  costType: CostType;
  amount: number;
  entryDate: string;
};

export async function createAndSubmitEntry(input: CreateEntryInput) {
  const entry = await requestJson<StagingEntry>("/staging", "POST", input);
  const submission = await requestJson<{ status: "APPROVED" | "SUBMITTED" }>(
    `/staging/${entry.id}/submit`,
    "POST",
    { notes: input.notes },
  );
  return { ...entry, status: submission.status };
}

export async function createPostingBatch(projectId: string, label: string) {
  return requestJson<{ id: string }>(
    `/projects/${encodeURIComponent(projectId)}/posting-batches`,
    "POST",
    { label },
  );
}

export async function approveEntry(entryId: string, postingBatchId: string) {
  return requestJson<{ status: "APPROVED"; postingBatchId: string }>(
    `/staging/${entryId}/approve`,
    "POST",
    { postingBatchId },
  );
}

export async function getProfitLoss(projectId: string) {
  return requestJson<ProfitLossResult>(
    `/projects/${encodeURIComponent(projectId)}/profit-loss`,
    "GET",
  );
}

export function closeOutUrl(projectId: string) {
  return `${API_BASE_URL}/projects/${encodeURIComponent(projectId)}/close-out.xlsx`;
}

export function tallyExportUrl(projectId: string) {
  return `${API_BASE_URL}/projects/${encodeURIComponent(projectId)}/tally.xml`;
}
