import test from "node:test";
import assert from "node:assert/strict";
import {
  allocateCustomerPayment,
  type CustomerMilestoneBalance,
} from "./customer-payments";

const rule = { cgstRate: 9, sgstRate: 9, igstRate: 0 };

function milestone(
  id: string,
  dueDate: string,
  stageOrder: number,
  baseOutstanding = 100_000,
): CustomerMilestoneBalance {
  return { id, dueDate, stageOrder, baseOutstanding, gstRule: rule };
}

test("GST-inclusive consent splits the receipt into taxable base and GST", () => {
  const result = allocateCustomerPayment({
    amount: 118_000,
    gstDeclarationConfirmed: true,
    milestones: [milestone("m1", "2026-04-01", 1)],
  });

  assert.deepEqual(result.allocations[0], {
    milestoneId: "m1",
    amount: 118_000,
    taxableBase: 100_000,
    gstAmount: 18_000,
    cgstAmount: 9_000,
    sgstAmount: 9_000,
    igstAmount: 0,
  });
  assert.equal(result.pendingGstLiability, 0);
  assert.equal(result.invoiceStatus, "GENERATED");
});

test("without declaration, GST is appended as a pending customer liability", () => {
  const result = allocateCustomerPayment({
    amount: 100_000,
    gstDeclarationConfirmed: false,
    milestones: [milestone("m1", "2026-04-01", 1)],
  });

  assert.equal(result.allocations[0]?.taxableBase, 100_000);
  assert.equal(result.allocations[0]?.gstAmount, 18_000);
  assert.equal(result.pendingGstLiability, 18_000);
  assert.equal(result.invoiceStatus, "GST_LIABILITY_PENDING");
});

test("automatic allocation follows earliest due date, then stage order", () => {
  const result = allocateCustomerPayment({
    amount: 150_000,
    gstDeclarationConfirmed: false,
    milestones: [
      milestone("later", "2026-05-01", 1),
      milestone("earlier-late-stage", "2026-04-01", 2),
      milestone("earlier-early-stage", "2026-04-01", 1),
    ],
  });

  assert.deepEqual(
    result.allocations.map((allocation) => allocation.milestoneId),
    ["earlier-early-stage", "earlier-late-stage"],
  );
  assert.equal(result.remainingPayment, 0);
});

test("manual allocation requires a reason and can override the priority order", () => {
  assert.throws(
    () =>
      allocateCustomerPayment({
        amount: 10_000,
        gstDeclarationConfirmed: false,
        milestones: [milestone("m1", "2026-04-01", 1)],
        manualAllocations: [{ milestoneId: "m1", amount: 10_000 }],
      }),
    /reason is required/i,
  );

  const result = allocateCustomerPayment({
    amount: 10_000,
    gstDeclarationConfirmed: false,
    milestones: [
      milestone("first", "2026-04-01", 1),
      milestone("manual", "2026-06-01", 1),
    ],
    manualAllocations: [{ milestoneId: "manual", amount: 10_000 }],
    overrideReason: "Customer requested allocation to the commercial unit",
  });

  assert.equal(result.allocations[0]?.milestoneId, "manual");
});
