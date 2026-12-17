import test from "node:test";
import assert from "node:assert/strict";
import {
  allocateVendorPayment,
  type VendorConsignmentBalance,
} from "./vendor-payments";

function consignment(
  id: string,
  receivedAt: string,
  invoiceReceived: boolean,
): VendorConsignmentBalance {
  return {
    id,
    receivedAt,
    liabilityAmount: 100_000,
    allocatedAmount: 0,
    invoiceReceived,
  };
}

test("vendor payments allocate FIFO within the project", () => {
  const result = allocateVendorPayment({
    amount: 150_000,
    consignments: [
      consignment("later", "2026-04-02", true),
      consignment("earlier", "2026-04-01", true),
    ],
  });

  assert.deepEqual(result.allocations, [
    { consignmentId: "earlier", amount: 100_000, unbilledLiability: false },
    { consignmentId: "later", amount: 50_000, unbilledLiability: false },
  ]);
});

test("payments toward consignments without invoices are flagged as unbilled liability", () => {
  const result = allocateVendorPayment({
    amount: 100_000,
    consignments: [consignment("unbilled", "2026-04-01", false)],
  });

  assert.equal(result.allocations[0]?.unbilledLiability, true);
});

test("vendor overpayments are rejected until that workflow is designed", () => {
  assert.throws(
    () =>
      allocateVendorPayment({
        amount: 100_001,
        consignments: [consignment("c1", "2026-04-01", true)],
      }),
    /overpayments are not supported/i,
  );
});
