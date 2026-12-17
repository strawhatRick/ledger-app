import { Prisma } from "@prisma/client";

type PostingInput = {
  tenantId: string;
  projectId: string;
  sourceType: string;
  sourceId: string;
  accountCode: string;
  entryType: "DEBIT" | "CREDIT";
  amount: string | number;
  taxComponent?: string;
};

export async function postAccountingEntries(
  tx: Prisma.TransactionClient,
  entries: PostingInput[],
) {
  for (const entry of entries) {
    if (Number(entry.amount) === 0) continue;
    await tx.accountingPosting.upsert({
      where: {
        tenantId_sourceType_sourceId_accountCode: {
          tenantId: entry.tenantId,
          sourceType: entry.sourceType,
          sourceId: entry.sourceId,
          accountCode: entry.accountCode,
        },
      },
      update: {
        entryType: entry.entryType,
        amount: new Prisma.Decimal(entry.amount),
        taxComponent: entry.taxComponent,
      },
      create: {
        tenantId: entry.tenantId,
        projectId: entry.projectId,
        sourceType: entry.sourceType,
        sourceId: entry.sourceId,
        accountCode: entry.accountCode,
        entryType: entry.entryType,
        amount: new Prisma.Decimal(entry.amount),
        taxComponent: entry.taxComponent,
      },
    });
  }
}

export function customerPaymentPostings(input: {
  tenantId: string;
  projectId: string;
  paymentId: string;
  cashReceived: string | number;
  taxableBase: string | number;
  gstAmount: string | number;
}) {
  return [
    {
      tenantId: input.tenantId,
      projectId: input.projectId,
      sourceType: "CUSTOMER_PAYMENT",
      sourceId: input.paymentId,
      accountCode: "CASH_RECEIPT",
      entryType: "DEBIT" as const,
      amount: input.cashReceived,
    },
    {
      tenantId: input.tenantId,
      projectId: input.projectId,
      sourceType: "CUSTOMER_PAYMENT",
      sourceId: input.paymentId,
      accountCode: "CUSTOMER_RECOVERY",
      entryType: "CREDIT" as const,
      amount: input.taxableBase,
    },
    {
      tenantId: input.tenantId,
      projectId: input.projectId,
      sourceType: "CUSTOMER_PAYMENT",
      sourceId: input.paymentId,
      accountCode: "CUSTOMER_GST_RECEIVABLE",
      entryType: "DEBIT" as const,
      amount: input.gstAmount,
    },
    {
      tenantId: input.tenantId,
      projectId: input.projectId,
      sourceType: "CUSTOMER_PAYMENT",
      sourceId: input.paymentId,
      accountCode: "OUTPUT_GST",
      entryType: "CREDIT" as const,
      amount: input.gstAmount,
      taxComponent: "OUTPUT_GST",
    },
  ];
}

export function customerGstSettlementPostings(input: {
  tenantId: string;
  projectId: string;
  paymentId: string;
  cashReceived: string | number;
}) {
  return [
    {
      tenantId: input.tenantId,
      projectId: input.projectId,
      sourceType: "CUSTOMER_GST_SETTLEMENT",
      sourceId: input.paymentId,
      accountCode: "CASH_RECEIPT",
      entryType: "DEBIT" as const,
      amount: input.cashReceived,
    },
    {
      tenantId: input.tenantId,
      projectId: input.projectId,
      sourceType: "CUSTOMER_GST_SETTLEMENT",
      sourceId: input.paymentId,
      accountCode: "CUSTOMER_GST_RECEIVABLE",
      entryType: "CREDIT" as const,
      amount: input.cashReceived,
    },
  ];
}

export function vendorInvoicePostings(input: {
  tenantId: string;
  projectId: string;
  invoiceId: string;
  taxableBase: string | number;
  gstAmount: string | number;
  totalAmount: string | number;
}) {
  return [
    {
      tenantId: input.tenantId,
      projectId: input.projectId,
      sourceType: "VENDOR_INVOICE",
      sourceId: input.invoiceId,
      accountCode: "PROJECT_EXPENSE",
      entryType: "DEBIT" as const,
      amount: input.taxableBase,
    },
    {
      tenantId: input.tenantId,
      projectId: input.projectId,
      sourceType: "VENDOR_INVOICE",
      sourceId: input.invoiceId,
      accountCode: "INPUT_GST",
      entryType: "DEBIT" as const,
      amount: input.gstAmount,
      taxComponent: "INPUT_GST",
    },
    {
      tenantId: input.tenantId,
      projectId: input.projectId,
      sourceType: "VENDOR_INVOICE",
      sourceId: input.invoiceId,
      accountCode: "VENDOR_PAYABLE",
      entryType: "CREDIT" as const,
      amount: input.totalAmount,
    },
  ];
}

export function vendorPaymentPostings(input: {
  tenantId: string;
  projectId: string;
  paymentId: string;
  amount: string | number;
}) {
  return [
    {
      tenantId: input.tenantId,
      projectId: input.projectId,
      sourceType: "VENDOR_PAYMENT",
      sourceId: input.paymentId,
      accountCode: "VENDOR_PAYABLE",
      entryType: "DEBIT" as const,
      amount: input.amount,
    },
    {
      tenantId: input.tenantId,
      projectId: input.projectId,
      sourceType: "VENDOR_PAYMENT",
      sourceId: input.paymentId,
      accountCode: "CASH_PAYMENT",
      entryType: "CREDIT" as const,
      amount: input.amount,
    },
  ];
}

export function stockConsumptionPostings(input: {
  tenantId: string;
  projectId: string;
  movementId: string;
  totalCost: string | number;
}) {
  return [
    {
      tenantId: input.tenantId,
      projectId: input.projectId,
      sourceType: "STOCK_CONSUMPTION",
      sourceId: input.movementId,
      accountCode: "PROJECT_EXPENSE",
      entryType: "DEBIT" as const,
      amount: input.totalCost,
    },
    {
      tenantId: input.tenantId,
      projectId: input.projectId,
      sourceType: "STOCK_CONSUMPTION",
      sourceId: input.movementId,
      accountCode: "INVENTORY",
      entryType: "CREDIT" as const,
      amount: input.totalCost,
    },
  ];
}
