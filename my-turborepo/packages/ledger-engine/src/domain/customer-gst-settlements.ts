export type CustomerGstInvoiceBalance = {
  invoiceId: string;
  issueDate: string | Date;
  gstLiability: string | number;
  settledAmount: string | number;
};

export type CustomerGstSettlementAllocation = {
  invoiceId: string;
  amount: number;
};

export type CustomerGstSettlementResult = {
  allocations: CustomerGstSettlementAllocation[];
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

export function allocateCustomerGstSettlement(
  amount: string | number,
  invoices: CustomerGstInvoiceBalance[],
): CustomerGstSettlementResult {
  const paymentCents = toCents(amount);
  if (paymentCents <= 0) {
    throw new Error("GST settlement amount must be greater than zero");
  }

  const ordered = [...invoices].sort((left, right) => {
    const issueDifference =
      new Date(left.issueDate).getTime() - new Date(right.issueDate).getTime();
    return issueDifference || left.invoiceId.localeCompare(right.invoiceId);
  });

  let remainingCents = paymentCents;
  const allocations: CustomerGstSettlementAllocation[] = [];
  for (const invoice of ordered) {
    if (remainingCents === 0) break;
    const outstandingCents = Math.max(
      0,
      toCents(invoice.gstLiability) - toCents(invoice.settledAmount),
    );
    if (outstandingCents === 0) continue;

    const allocationCents = Math.min(remainingCents, outstandingCents);
    allocations.push({ invoiceId: invoice.invoiceId, amount: fromCents(allocationCents) });
    remainingCents -= allocationCents;
  }

  if (remainingCents > 0) {
    throw new Error(
      "GST settlement exceeds the outstanding customer GST liability; overpayments are not supported yet",
    );
  }

  return {
    allocations,
    totalAllocated: fromCents(paymentCents),
  };
}
