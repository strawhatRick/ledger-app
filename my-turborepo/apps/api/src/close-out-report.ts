import ExcelJS from "exceljs";
import type { CostType } from "@ledger/engine";
import type { CloseOutLedgerEntry } from "./prisma-repository";

type BatchTotals = { income: number; expense: number };
type VendorTotals = { income: number; expense: number };
type CostTotals = Record<CostType, number>;

function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

export function createCloseOutWorkbook(
  projectId: string,
  entries: CloseOutLedgerEntry[],
): ExcelJS.Workbook {
  let totalIncome = 0;
  let totalExpense = 0;

  const batchSummary: Record<string, BatchTotals> = {};
  const vendorSummary: Record<string, VendorTotals> = {};
  const costBreakdown: CostTotals = {
    LABOR: 0,
    MATERIAL: 0,
    OTHER: 0,
  };

  for (const entry of entries) {
    const vendorKey = entry.vendorName || entry.partyId;
    const batchTotals = (batchSummary[entry.postingBatchId] ??= {
      income: 0,
      expense: 0,
    });
    const vendorTotals = (vendorSummary[vendorKey] ??= {
      income: 0,
      expense: 0,
    });

    if (entry.entryType === "INCOME") {
      totalIncome += entry.amount;
      batchTotals.income += entry.amount;
      vendorTotals.income += entry.amount;
      continue;
    }

    totalExpense += entry.amount;
    batchTotals.expense += entry.amount;
    vendorTotals.expense += entry.amount;
    costBreakdown[entry.costType] += entry.amount;
  }

  const workbook = new ExcelJS.Workbook();

  const summarySheet = workbook.addWorksheet("Project Summary");
  summarySheet.addRow(["Project ID", projectId]);
  summarySheet.addRow(["Total Income", totalIncome]);
  summarySheet.addRow(["Total Expense", totalExpense]);
  summarySheet.addRow(["Profit / Loss", totalIncome - totalExpense]);
  summarySheet.getColumn(1).width = 24;
  summarySheet.getColumn(2).width = 22;

  const batchSheet = workbook.addWorksheet("Posting Batch Summary");
  batchSheet.addRow(["Batch ID", "Income", "Expense"]);
  for (const [batchId, totals] of Object.entries(batchSummary)) {
    batchSheet.addRow([batchId, totals.income, totals.expense]);
  }
  batchSheet.columns.forEach((column) => {
    column.width = 25;
  });

  const ledgerSheet = workbook.addWorksheet("Ledger Entries");
  ledgerSheet.addRow([
    "Date",
    "Vendor",
    "Party",
    "Category",
    "Type",
    "Cost Type",
    "Amount",
    "Posting Batch",
  ]);
  for (const entry of entries) {
    ledgerSheet.addRow([
      dateOnly(entry.entryDate),
      entry.vendorName || entry.partyId,
      entry.partyId,
      entry.ledgerCategoryId,
      entry.entryType,
      entry.costType,
      entry.amount,
      entry.postingBatchId,
    ]);
  }
  ledgerSheet.columns.forEach((column) => {
    column.width = 22;
  });

  const vendorSheet = workbook.addWorksheet("Vendor Summary");
  vendorSheet.addRow(["Vendor", "Income", "Expense", "Net"]);
  for (const [vendor, totals] of Object.entries(vendorSummary)) {
    vendorSheet.addRow([
      vendor,
      totals.income,
      totals.expense,
      totals.income - totals.expense,
    ]);
  }
  vendorSheet.columns.forEach((column) => {
    column.width = 24;
  });

  const costSheet = workbook.addWorksheet("Cost Breakdown");
  costSheet.addRow(["Cost Type", "Expense Total"]);
  costSheet.addRow(["LABOR", costBreakdown.LABOR]);
  costSheet.addRow(["MATERIAL", costBreakdown.MATERIAL]);
  costSheet.addRow(["OTHER", costBreakdown.OTHER]);
  costSheet.getColumn(1).width = 24;
  costSheet.getColumn(2).width = 22;

  return workbook;
}
