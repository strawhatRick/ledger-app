export type GstRuleInput = {
  cgstRate: string | number;
  sgstRate: string | number;
  igstRate: string | number;
};

export type CustomerMilestoneBalance = {
  id: string;
  dueDate: string | Date;
  stageOrder: number;
  baseOutstanding: string | number;
  gstRule: GstRuleInput;
};

export type ManualAllocation = {
  milestoneId: string;
  amount: string | number;
};

export type AllocateCustomerPaymentInput = {
  amount: string | number;
  gstDeclarationConfirmed: boolean;
  milestones: CustomerMilestoneBalance[];
  manualAllocations?: ManualAllocation[];
  overrideReason?: string;
};

export type CustomerPaymentAllocation = {
  milestoneId: string;
  amount: number;
  taxableBase: number;
  gstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
};

export type CustomerPaymentAllocationResult = {
  allocations: CustomerPaymentAllocation[];
  totalAllocated: number;
  remainingPayment: number;
  pendingGstLiability: number;
  invoiceStatus: "GENERATED" | "GST_LIABILITY_PENDING";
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

function rateBps(value: string | number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`Invalid GST rate: ${value}`);
  }

  return Math.round(parsed * 100);
}

function splitGst(gstCents: number, rule: GstRuleInput) {
  const cgstBps = rateBps(rule.cgstRate);
  const sgstBps = rateBps(rule.sgstRate);
  const igstBps = rateBps(rule.igstRate);
  const totalBps = cgstBps + sgstBps + igstBps;

  if (totalBps === 0 || gstCents === 0) {
    return { cgstCents: 0, sgstCents: 0, igstCents: gstCents };
  }

  const cgstCents = Math.floor((gstCents * cgstBps) / totalBps);
  const sgstCents = Math.floor((gstCents * sgstBps) / totalBps);
  const igstCents = gstCents - cgstCents - sgstCents;
  return { cgstCents, sgstCents, igstCents };
}

function calculateAllocation(
  amountCents: number,
  milestone: CustomerMilestoneBalance,
  gstDeclarationConfirmed: boolean,
): CustomerPaymentAllocation {
  const cgstBps = rateBps(milestone.gstRule.cgstRate);
  const sgstBps = rateBps(milestone.gstRule.sgstRate);
  const igstBps = rateBps(milestone.gstRule.igstRate);
  const totalBps = cgstBps + sgstBps + igstBps;

  let taxableBaseCents: number;
  let gstCents: number;

  if (gstDeclarationConfirmed) {
    taxableBaseCents =
      totalBps === 0
        ? amountCents
        : Math.round((amountCents * 10_000) / (10_000 + totalBps));
    gstCents = amountCents - taxableBaseCents;
  } else {
    taxableBaseCents = amountCents;
    gstCents = Math.round((taxableBaseCents * totalBps) / 10_000);
  }

  const split = splitGst(gstCents, milestone.gstRule);
  return {
    milestoneId: milestone.id,
    amount: fromCents(amountCents),
    taxableBase: fromCents(taxableBaseCents),
    gstAmount: fromCents(gstCents),
    cgstAmount: fromCents(split.cgstCents),
    sgstAmount: fromCents(split.sgstCents),
    igstAmount: fromCents(split.igstCents),
  };
}

function sortedMilestones(milestones: CustomerMilestoneBalance[]) {
  return [...milestones].sort((left, right) => {
    const dueDateDifference =
      new Date(left.dueDate).getTime() - new Date(right.dueDate).getTime();
    return dueDateDifference || left.stageOrder - right.stageOrder;
  });
}

export function allocateCustomerPayment(
  input: AllocateCustomerPaymentInput,
): CustomerPaymentAllocationResult {
  const amountCents = toCents(input.amount);
  if (amountCents <= 0) {
    throw new Error("Customer payment amount must be greater than zero");
  }

  const milestonesById = new Map(input.milestones.map((item) => [item.id, item]));
  const manual = input.manualAllocations;
  if (manual && manual.length > 0 && !input.overrideReason?.trim()) {
    throw new Error("A reason is required for a manual milestone allocation");
  }

  const allocationOrder = manual
    ? manual.map((item) => {
        const milestone = milestonesById.get(item.milestoneId);
        if (!milestone) {
          throw new Error(`Unknown milestone: ${item.milestoneId}`);
        }
        return { milestone, requestedCents: toCents(item.amount) };
      })
    : sortedMilestones(input.milestones).map((milestone) => ({
        milestone,
        requestedCents: undefined,
      }));

  let remainingCents = amountCents;
  const allocations: CustomerPaymentAllocation[] = [];

  for (const { milestone, requestedCents } of allocationOrder) {
    if (remainingCents === 0) break;

    const baseOutstandingCents = toCents(milestone.baseOutstanding);
    if (baseOutstandingCents === 0) continue;

    const totalRateBps =
      rateBps(milestone.gstRule.cgstRate) +
      rateBps(milestone.gstRule.sgstRate) +
      rateBps(milestone.gstRule.igstRate);
    const grossOutstandingCents = input.gstDeclarationConfirmed
      ? Math.round((baseOutstandingCents * (10_000 + totalRateBps)) / 10_000)
      : baseOutstandingCents;
    const availableCents = Math.min(remainingCents, grossOutstandingCents);
    const allocationCents =
      requestedCents === undefined
        ? availableCents
        : Math.min(availableCents, requestedCents);

    if (allocationCents === 0) continue;
    allocations.push(
      calculateAllocation(
        allocationCents,
        milestone,
        input.gstDeclarationConfirmed,
      ),
    );
    remainingCents -= allocationCents;
  }

  const totalAllocated = allocations.reduce(
    (sum, allocation) => sum + allocation.amount,
    0,
  );
  if (remainingCents > 0) {
    throw new Error(
      "Customer payment exceeds the available milestone balance; overpayments are not supported yet",
    );
  }
  const pendingGstLiability = input.gstDeclarationConfirmed
    ? 0
    : allocations.reduce((sum, allocation) => sum + allocation.gstAmount, 0);

  return {
    allocations,
    totalAllocated: Number(totalAllocated.toFixed(2)),
    remainingPayment: fromCents(remainingCents),
    pendingGstLiability: Number(pendingGstLiability.toFixed(2)),
    invoiceStatus:
      pendingGstLiability > 0 ? "GST_LIABILITY_PENDING" : "GENERATED",
  };
}
