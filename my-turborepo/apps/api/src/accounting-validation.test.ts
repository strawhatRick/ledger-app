import test from "node:test";
import assert from "node:assert/strict";
import { parseGstDeclarationBody } from "./validation";
import { validateVendorInvoiceAmounts } from "./vendor-payment-service";

test("GST declaration input defaults confirmation date and accepts attachment", () => {
  const result = parseGstDeclarationBody({
    method: "SIGNED_CUSTOMER_DECLARATION",
    attachmentId: "attachment-1",
  });

  assert.equal(result.method, "SIGNED_CUSTOMER_DECLARATION");
  assert.equal(result.attachmentId, "attachment-1");
  assert.ok(result.confirmedAt instanceof Date);
});

test("vendor invoice validation accepts a balanced GST invoice", () => {
  assert.doesNotThrow(() =>
    validateVendorInvoiceAmounts({
      consignmentId: "consignment-1",
      invoiceNumber: "INV-1",
      invoiceDate: new Date("2026-12-17"),
      receivedAt: new Date("2026-12-17"),
      taxTreatment: "GST_APPLICABLE",
      taxableBase: "100000.00",
      cgstAmount: "9000.00",
      sgstAmount: "9000.00",
      igstAmount: "0.00",
      totalAmount: "118000.00",
    }),
  );
});

test("vendor invoice validation rejects mismatched totals", () => {
  assert.throws(
    () =>
      validateVendorInvoiceAmounts({
        consignmentId: "consignment-1",
        invoiceNumber: "INV-1",
        invoiceDate: new Date("2026-12-17"),
        receivedAt: new Date("2026-12-17"),
        taxTreatment: "GST_APPLICABLE",
        taxableBase: "100000.00",
        cgstAmount: "9000.00",
        sgstAmount: "9000.00",
        igstAmount: "0.00",
        totalAmount: "117999.00",
      }),
    /total must equal taxable base/i,
  );
});

test("non-taxable vendor invoice cannot carry GST components", () => {
  assert.throws(
    () =>
      validateVendorInvoiceAmounts({
        consignmentId: "consignment-1",
        invoiceNumber: "INV-1",
        invoiceDate: new Date("2026-12-17"),
        receivedAt: new Date("2026-12-17"),
        taxTreatment: "GST_NOT_APPLICABLE",
        taxableBase: "100000.00",
        cgstAmount: "9000.00",
        sgstAmount: "0.00",
        igstAmount: "0.00",
        totalAmount: "109000.00",
      }),
    /zero tax components/i,
  );
});
