export type VendorConsignmentBalance = {
  id: string;
  receivedAt: string | Date;
  liabilityAmount: string | number;
  allocatedAmount: string | number;
  invoiceReceived: boolean;
};

export type AllocateVendorPaymentInput = {
  amount: string | number;
  consignments: VendorConsignmentBalance[];
};

export type VendorPaymentAllocation = {
  consignmentId: string;
  amount: number;
  unbilledLiability: boolean;
};

export type VendorPaymentAllocationResult = {
  allocations: VendorPaymentAllocation[];
  totalAllocated: number;
};

function toCents(value: string | number): number {
  const text = String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    throw new Error(`Invalid non-negative monetary value: ${value}`);
  }

  const [whole, fraction = ""] = text.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

function fromCents(value: number): number {
  return Number((value / 100).toFixed(2));
}

export function allocateVendorPayment(
  input: AllocateVendorPaymentInput,
): VendorPaymentAllocationResult {
  const paymentCents = toCents(input.amount);
  if (paymentCents <= 0) {
    throw new Error("Vendor payment amount must be greater than zero");
  }

  const consignments = [...input.consignments].sort((left, right) => {
    const receivedDifference =
      new Date(left.receivedAt).getTime() - new Date(right.receivedAt).getTime();
    return receivedDifference || left.id.localeCompare(right.id);
  });

  let remainingCents = paymentCents;
  const allocations: VendorPaymentAllocation[] = [];

  for (const consignment of consignments) {
    if (remainingCents === 0) break;

    const outstandingCents = Math.max(
      0,
      toCents(consignment.liabilityAmount) -
        toCents(consignment.allocatedAmount),
    );
    if (outstandingCents === 0) continue;

    const allocationCents = Math.min(remainingCents, outstandingCents);
    allocations.push({
      consignmentId: consignment.id,
      amount: fromCents(allocationCents),
      unbilledLiability: !consignment.invoiceReceived,
    });
    remainingCents -= allocationCents;
  }

  if (remainingCents > 0) {
    throw new Error(
      "Vendor payment exceeds the outstanding consignment liability; overpayments are not supported yet",
    );
  }

  return {
    allocations,
    totalAllocated: fromCents(paymentCents),
  };
}
