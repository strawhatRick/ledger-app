import { transact, type Database } from "./transaction";
import {
  allocateVendorPayment,
  type AllocateVendorPaymentInput,
} from "@ledger/engine";
import { Prisma } from "@prisma/client";
import {
  postAccountingEntries,
  vendorInvoicePostings,
  vendorPaymentPostings,
} from "./accounting-posting-service";

export type CreateVendorConsignmentInput = {
  tenantId: string;
  projectId: string;
  vendorId: string;
  reference: string;
  receivedAt: Date;
  liabilityAmount: string;
};

export type ReceiveVendorInvoiceInput = {
  consignmentId: string;
  invoiceNumber: string;
  invoiceDate: Date;
  receivedAt: Date;
  taxTreatment: "GST_APPLICABLE" | "GST_NOT_APPLICABLE" | "GST_PENDING";
  taxableBase: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  totalAmount: string;
};

export type CreateVendorPaymentInput = {
  tenantId: string;
  projectId: string;
  vendorId: string;
  paidAt: Date;
  amount: string;
  reference?: string | null;
};

export type ReconcileVendorInvoiceInput = {
  tenantId: string;
  invoiceId: string;
};

export class VendorInvoiceNotFoundError extends Error {}
export class VendorInvoiceReconciliationError extends Error {}

function moneyCents(value: string): number {
  const [whole, fraction = ""] = value.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export function validateVendorInvoiceAmounts(input: ReceiveVendorInvoiceInput) {
  const taxableBase = moneyCents(input.taxableBase);
  const cgst = moneyCents(input.cgstAmount);
  const sgst = moneyCents(input.sgstAmount);
  const igst = moneyCents(input.igstAmount);
  const total = moneyCents(input.totalAmount);

  if (input.taxTreatment === "GST_NOT_APPLICABLE" && cgst + sgst + igst !== 0) {
    throw new Error(
      "GST_NOT_APPLICABLE invoices must have zero tax components",
    );
  }
  if (total !== taxableBase + cgst + sgst + igst) {
    throw new Error(
      "Vendor invoice total must equal taxable base plus GST components",
    );
  }
}

function decimalToNumber(value: Prisma.Decimal): number {
  return Number(value.toString());
}

export async function createVendorConsignment(
  prisma: Database,
  input: CreateVendorConsignmentInput,
) {
  return prisma.vendorConsignment.create({
    data: {
      tenantId: input.tenantId,
      projectId: input.projectId,
      vendorId: input.vendorId,
      reference: input.reference,
      receivedAt: input.receivedAt,
      liabilityAmount: new Prisma.Decimal(input.liabilityAmount),
    },
  });
}

export async function receiveVendorInvoice(
  prisma: Database,
  input: ReceiveVendorInvoiceInput,
) {
  return transact(prisma, async (tx) => {
    validateVendorInvoiceAmounts(input);
    const consignment = await tx.vendorConsignment.findUnique({
      where: { id: input.consignmentId },
      include: { invoice: true },
    });

    if (!consignment) {
      throw new Error(`Vendor consignment not found: ${input.consignmentId}`);
    }
    if (consignment.invoice) {
      throw new Error("A vendor invoice already exists for this consignment");
    }

    const invoice = await tx.vendorInvoice.create({
      data: {
        tenantId: consignment.tenantId,
        vendorId: consignment.vendorId,
        consignmentId: consignment.id,
        invoiceNumber: input.invoiceNumber,
        invoiceDate: input.invoiceDate,
        receivedAt: input.receivedAt,
        taxTreatment: input.taxTreatment,
        taxableBase: new Prisma.Decimal(input.taxableBase),
        cgstAmount: new Prisma.Decimal(input.cgstAmount),
        sgstAmount: new Prisma.Decimal(input.sgstAmount),
        igstAmount: new Prisma.Decimal(input.igstAmount),
        totalAmount: new Prisma.Decimal(input.totalAmount),
      },
    });

    await postAccountingEntries(
      tx,
      vendorInvoicePostings({
        tenantId: consignment.tenantId,
        projectId: consignment.projectId,
        invoiceId: invoice.id,
        taxableBase: input.taxableBase,
        gstAmount:
          Number(input.cgstAmount) +
          Number(input.sgstAmount) +
          Number(input.igstAmount),
        totalAmount: input.totalAmount,
      }),
    );

    await tx.vendorConsignment.update({
      where: { id: consignment.id },
      data: { status: "INVOICED" },
    });
    await tx.vendorPaymentAllocation.updateMany({
      where: { consignmentId: consignment.id, unbilledLiability: true },
      data: { unbilledLiability: false },
    });

    return invoice;
  });
}

export async function reconcileVendorInvoice(
  prisma: Database,
  input: ReconcileVendorInvoiceInput,
) {
  return transact(prisma, async (tx) => {
    const invoice = await tx.vendorInvoice.findUnique({
      where: { id: input.invoiceId },
      include: {
        consignment: {
          include: { payments: { select: { amount: true } } },
        },
      },
    });

    if (!invoice || invoice.tenantId !== input.tenantId) {
      throw new VendorInvoiceNotFoundError(
        `Vendor invoice not found: ${input.invoiceId}`,
      );
    }
    if (invoice.status === "RECONCILED") {
      return invoice;
    }
    if (
      invoice.totalAmount.toString() !==
      invoice.consignment.liabilityAmount.toString()
    ) {
      throw new VendorInvoiceReconciliationError(
        "Vendor invoice total does not match the consignment liability; reconciliation requires a reviewed adjustment",
      );
    }

    const paidAmount = invoice.consignment.payments.reduce(
      (sum, payment) => sum + decimalToNumber(payment.amount),
      0,
    );
    const fullyPaid =
      paidAmount >= decimalToNumber(invoice.consignment.liabilityAmount);
    const updatedInvoice = await tx.vendorInvoice.update({
      where: { id: invoice.id },
      data: { status: "RECONCILED" },
    });
    if (fullyPaid) {
      await tx.vendorConsignment.update({
        where: { id: invoice.consignmentId },
        data: { status: "CLOSED" },
      });
    }

    return updatedInvoice;
  });
}

export async function createVendorPayment(
  prisma: Database,
  input: CreateVendorPaymentInput,
) {
  return transact(prisma, async (tx) => {
    const consignments = await tx.vendorConsignment.findMany({
      where: {
        tenantId: input.tenantId,
        projectId: input.projectId,
        vendorId: input.vendorId,
      },
      include: {
        invoice: { select: { id: true } },
        payments: { select: { amount: true } },
      },
      orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
    });

    const allocationInput: AllocateVendorPaymentInput = {
      amount: input.amount,
      consignments: consignments.map((consignment) => ({
        id: consignment.id,
        receivedAt: consignment.receivedAt,
        liabilityAmount: consignment.liabilityAmount.toString(),
        allocatedAmount: consignment.payments
          .reduce((sum, payment) => sum + decimalToNumber(payment.amount), 0)
          .toFixed(2),
        invoiceReceived: Boolean(consignment.invoice),
      })),
    };
    const allocation = allocateVendorPayment(allocationInput);

    const payment = await tx.vendorPayment.create({
      data: {
        tenantId: input.tenantId,
        projectId: input.projectId,
        vendorId: input.vendorId,
        paidAt: input.paidAt,
        amount: new Prisma.Decimal(input.amount),
        reference: input.reference ?? undefined,
      },
    });

    await Promise.all(
      allocation.allocations.map((item) =>
        tx.vendorPaymentAllocation.create({
          data: {
            paymentId: payment.id,
            consignmentId: item.consignmentId,
            amount: new Prisma.Decimal(item.amount),
            unbilledLiability: item.unbilledLiability,
          },
        }),
      ),
    );

    await postAccountingEntries(
      tx,
      vendorPaymentPostings({
        tenantId: input.tenantId,
        projectId: input.projectId,
        paymentId: payment.id,
        amount: input.amount,
      }),
    );

    return {
      paymentId: payment.id,
      totalAllocated: allocation.totalAllocated,
      allocations: allocation.allocations,
    };
  });
}

export async function getVendorBalance(
  prisma: Database,
  tenantId: string,
  projectId: string,
  vendorId: string,
) {
  const consignments = await prisma.vendorConsignment.findMany({
    where: { tenantId, projectId, vendorId },
    include: {
      invoice: true,
      payments: { select: { amount: true, unbilledLiability: true } },
    },
    orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
  });

  const balances = consignments.map((consignment) => {
    const paid = consignment.payments.reduce(
      (sum, payment) => sum + decimalToNumber(payment.amount),
      0,
    );
    const unbilledPaid = consignment.payments
      .filter((payment) => payment.unbilledLiability)
      .reduce((sum, payment) => sum + decimalToNumber(payment.amount), 0);
    const liability = decimalToNumber(consignment.liabilityAmount);
    return {
      consignmentId: consignment.id,
      reference: consignment.reference,
      receivedAt: consignment.receivedAt,
      liabilityAmount: liability,
      paidAmount: Number(paid.toFixed(2)),
      outstandingAmount: Number(Math.max(0, liability - paid).toFixed(2)),
      invoiceReceived: Boolean(consignment.invoice),
      unbilledPaidAmount: Number(unbilledPaid.toFixed(2)),
      status: consignment.status,
    };
  });

  return {
    tenantId,
    projectId,
    vendorId,
    totalLiability: Number(
      balances.reduce((sum, item) => sum + item.liabilityAmount, 0).toFixed(2),
    ),
    totalPaid: Number(
      balances.reduce((sum, item) => sum + item.paidAmount, 0).toFixed(2),
    ),
    totalOutstanding: Number(
      balances
        .reduce((sum, item) => sum + item.outstandingAmount, 0)
        .toFixed(2),
    ),
    totalUnbilledPaid: Number(
      balances
        .reduce((sum, item) => sum + item.unbilledPaidAmount, 0)
        .toFixed(2),
    ),
    consignments: balances,
  };
}
