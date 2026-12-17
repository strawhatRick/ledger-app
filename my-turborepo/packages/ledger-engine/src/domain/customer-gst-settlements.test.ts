import test from "node:test";
import assert from "node:assert/strict";
import { allocateCustomerGstSettlement } from "./customer-gst-settlements";

test("customer GST settlement allocates FIFO across pending invoices", () => {
  const result = allocateCustomerGstSettlement("1500.00", [
    { invoiceId: "later", issueDate: "2026-05-02", gstLiability: 1000, settledAmount: 0 },
    { invoiceId: "earlier", issueDate: "2026-05-01", gstLiability: 1000, settledAmount: 250 },
  ]);

  assert.deepEqual(result.allocations, [
    { invoiceId: "earlier", amount: 750 },
    { invoiceId: "later", amount: 750 },
  ]);
  assert.equal(result.totalAllocated, 1500);
});

test("customer GST settlement rejects overpayment", () => {
  assert.throws(
    () => allocateCustomerGstSettlement("1001.00", [
      { invoiceId: "invoice-1", issueDate: "2026-05-01", gstLiability: 1000, settledAmount: 0 },
    ]),
    /exceeds the outstanding/i,
  );
});
