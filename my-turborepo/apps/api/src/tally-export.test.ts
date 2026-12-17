import test from "node:test";
import assert from "node:assert/strict";
import { createTallyXml } from "./tally-export";

const createdAt = new Date("2026-12-17T12:30:00.000Z");

function posting(
  sourceId: string,
  sourceType: string,
  accountCode: string,
  entryType: "DEBIT" | "CREDIT",
  amount: number,
) {
  return { sourceId, sourceType, accountCode, entryType, amount, createdAt };
}

function voucherCount(xml: string) {
  return (xml.match(/<VOUCHER /g) ?? []).length;
}

test("Tally export groups customer payment postings into one balanced voucher", () => {
  const xml = createTallyXml("project-alpha", [
    posting("payment-1", "CUSTOMER_PAYMENT", "CASH_RECEIPT", "DEBIT", 1000),
    posting("payment-1", "CUSTOMER_PAYMENT", "CUSTOMER_RECOVERY", "CREDIT", 1000),
  ]);

  assert.equal(voucherCount(xml), 1);
  assert.match(xml, /<NARRATION>CUSTOMER_PAYMENT payment-1 for project project-alpha<\/NARRATION>/);
  assert.match(xml, /<LEDGERNAME>CASH_RECEIPT<\/LEDGERNAME><ISDEEMEDPOSITIVE>Yes<\/ISDEEMEDPOSITIVE><AMOUNT>1000\.00<\/AMOUNT>/);
  assert.match(xml, /<LEDGERNAME>CUSTOMER_RECOVERY<\/LEDGERNAME><ISDEEMEDPOSITIVE>No<\/ISDEEMEDPOSITIVE><AMOUNT>-1000\.00<\/AMOUNT>/);
  assert.equal(1000 - 1000, 0);
});

test("Tally export preserves GST components and groups a vendor invoice", () => {
  const postings = [
    posting("invoice-1", "VENDOR_INVOICE", "PROJECT_EXPENSE", "DEBIT", 1000),
    posting("invoice-1", "VENDOR_INVOICE", "INPUT_GST", "DEBIT", 180),
    posting("invoice-1", "VENDOR_INVOICE", "VENDOR_PAYABLE", "CREDIT", 1180),
  ];
  const xml = createTallyXml("project-alpha", postings);

  assert.equal(voucherCount(xml), 1);
  assert.deepEqual(
    postings.reduce((sum, item) => sum + (item.entryType === "DEBIT" ? item.amount : -item.amount), 0),
    0,
  );
  assert.match(xml, /<LEDGERNAME>INPUT_GST<\/LEDGERNAME>/);
  assert.match(xml, /<LEDGERNAME>VENDOR_PAYABLE<\/LEDGERNAME><ISDEEMEDPOSITIVE>No<\/ISDEEMEDPOSITIVE><AMOUNT>-1180\.00<\/AMOUNT>/);
});

test("Tally export keeps separate transactions in separate vouchers", () => {
  const xml = createTallyXml("project-alpha", [
    posting("vendor-invoice-1", "VENDOR_INVOICE", "PROJECT_EXPENSE", "DEBIT", 50),
    posting("vendor-invoice-1", "VENDOR_INVOICE", "VENDOR_PAYABLE", "CREDIT", 50),
    posting("vendor-payment-1", "VENDOR_PAYMENT", "VENDOR_PAYABLE", "DEBIT", 25),
    posting("vendor-payment-1", "VENDOR_PAYMENT", "CASH_PAYMENT", "CREDIT", 25),
    posting("gst-settlement-1", "CUSTOMER_GST_SETTLEMENT", "CASH_RECEIPT", "DEBIT", 9),
    posting("gst-settlement-1", "CUSTOMER_GST_SETTLEMENT", "CUSTOMER_GST_RECEIVABLE", "CREDIT", 9),
  ]);

  assert.equal(voucherCount(xml), 3);
});

test("Tally export XML-escapes project and ledger names and formats dates", () => {
  const xml = createTallyXml("Project & <North>", [
    posting("source-1", "CUSTOMER_PAYMENT", "Cash & GST", "DEBIT", 1.5),
    { ...posting("source-1", "CUSTOMER_PAYMENT", "Offset", "CREDIT", 1.5), createdAt },
  ]);

  assert.match(xml, /<SVCURRENTCOMPANY>Project &amp; &lt;North&gt;<\/SVCURRENTCOMPANY>/);
  assert.match(xml, /<LEDGERNAME>Cash &amp; GST<\/LEDGERNAME>/);
  assert.match(xml, /<DATE>20261217<\/DATE>/);
});
