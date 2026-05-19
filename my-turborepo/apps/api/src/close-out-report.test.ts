import test from "node:test";
import assert from "node:assert/strict";
import { createCloseOutWorkbook } from "./close-out-report";
import type { CloseOutLedgerEntry } from "./prisma-repository";

test("close-out workbook includes required sheets and aggregations", () => {
  const entries: CloseOutLedgerEntry[] = [
    {
      entryDate: new Date("2026-04-01"),
      partyId: "party-1",
      vendorName: "ACME Cement",
      ledgerCategoryId: "MATERIALS",
      entryType: "EXPENSE",
      costType: "MATERIAL",
      amount: 1000,
      postingBatchId: "batch-1",
    },
    {
      entryDate: new Date("2026-04-02"),
      partyId: "party-2",
      vendorName: "Build Crew",
      ledgerCategoryId: "LABOR",
      entryType: "EXPENSE",
      costType: "LABOR",
      amount: 500,
      postingBatchId: "batch-1",
    },
    {
      entryDate: new Date("2026-04-03"),
      partyId: "party-3",
      vendorName: "Client A",
      ledgerCategoryId: "REVENUE",
      entryType: "INCOME",
      costType: "OTHER",
      amount: 3000,
      postingBatchId: "batch-1",
    },
  ];

  const workbook = createCloseOutWorkbook("project-1", entries);

  assert.deepEqual(
    workbook.worksheets.map((sheet) => sheet.name),
    [
      "Project Summary",
      "Posting Batch Summary",
      "Ledger Entries",
      "Vendor Summary",
      "Cost Breakdown",
    ],
  );

  const costSheet = workbook.getWorksheet("Cost Breakdown");
  assert.ok(costSheet);
  assert.equal(costSheet.getRow(2).getCell(2).value, 500);
  assert.equal(costSheet.getRow(3).getCell(2).value, 1000);
  assert.equal(costSheet.getRow(4).getCell(2).value, 0);
});
