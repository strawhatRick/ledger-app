import { transact, type Database } from "./transaction";
import {
  allocateCustomerGstSettlement,
  allocateCustomerPayment,
  type AllocateCustomerPaymentInput,
} from "@ledger/engine";
import { Prisma } from "@prisma/client";
import {
  customerGstSettlementPostings,
  customerPaymentPostings,
  postAccountingEntries,
} from "./accounting-posting-service";

export type CreateCustomerPaymentInput = {
  agreementId: string;
  amount: string;
  receivedAt: Date;
  reference?: string | null;
  manualAllocations?: AllocateCustomerPaymentInput["manualAllocations"];
  overrideReason?: string;
};

export type CreateGstDeclarationInput = {
  agreementId: string;
  tenantId?: string | null;
  method: string;
  attachmentId?: string | null;
  confirmedAt: Date;
};

export type CreateCustomerGstSettlementInput = {
  agreementId: string;
  tenantId: string;
  amount: string;
  receivedAt: Date;
  reference?: string | null;
};

function financialYear(date: Date): string {
  const year = date.getUTCFullYear();
  const startYear = date.getUTCMonth() >= 3 ? year : year - 1;
  return `${startYear}-${String((startYear + 1) % 100).padStart(2, "0")}`;
}

function gstPeriod(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function decimalToNumber(value: Prisma.Decimal): number {
  return Number(value.toString());
}

export async function createGstDeclaration(
  prisma: Database,
  input: CreateGstDeclarationInput,
) {
  return transact(prisma, async (tx) => {
    const agreement = await tx.customerAgreement.findUnique({
      where: { id: input.agreementId },
      include: { gstDeclaration: true },
    });

    if (!agreement) {
      throw new Error(`Customer agreement not found: ${input.agreementId}`);
    }
    if (input.tenantId && input.tenantId !== agreement.tenantId) {
      throw new Error(
        "Customer agreement does not belong to the requested tenant",
      );
    }
    if (agreement.gstDeclaration) {
      throw new Error("GST declaration is immutable and already exists");
    }

    if (input.attachmentId) {
      const attachment = await tx.attachment.findUnique({
        where: { id: input.attachmentId },
      });
      if (
        !attachment ||
        attachment.tenantId !== agreement.tenantId ||
        attachment.entityId !== agreement.id
      ) {
        throw new Error(
          "GST declaration attachment does not belong to this agreement",
        );
      }
    }

    return tx.gstDeclaration.create({
      data: {
        agreementId: agreement.id,
        confirmedAt: input.confirmedAt,
        method: input.method,
        attachmentId: input.attachmentId ?? undefined,
        immutable: true,
      },
    });
  });
}

export async function createCustomerPayment(
  prisma: Database,
  input: CreateCustomerPaymentInput,
) {
  return transact(prisma, async (tx) => {
    const agreement = await tx.customerAgreement.findUnique({
      where: { id: input.agreementId },
      include: {
        gstDeclaration: true,
        milestones: {
          include: {
            gstRule: true,
            allocations: {
              select: { taxableBase: true },
            },
          },
        },
      },
    });

    if (!agreement) {
      throw new Error(`Customer agreement not found: ${input.agreementId}`);
    }

    if (agreement.status !== "ACTIVE") {
      throw new Error(
        "Customer payments can only be recorded on active agreements",
      );
    }

    const allocationInput: AllocateCustomerPaymentInput = {
      amount: input.amount,
      gstDeclarationConfirmed: agreement.gstDeclaration?.immutable === true,
      milestones: agreement.milestones.map((milestone) => ({
        id: milestone.id,
        dueDate: milestone.dueDate,
        stageOrder: milestone.stageOrder,
        baseOutstanding: Math.max(
          0,
          decimalToNumber(milestone.baseAmount) -
            milestone.allocations.reduce(
              (sum, allocation) =>
                sum + decimalToNumber(allocation.taxableBase),
              0,
            ),
        ).toFixed(2),
        gstRule: {
          cgstRate: milestone.gstRule.cgstRate.toString(),
          sgstRate: milestone.gstRule.sgstRate.toString(),
          igstRate: milestone.gstRule.igstRate.toString(),
        },
      })),
      manualAllocations: input.manualAllocations,
      overrideReason: input.overrideReason,
    };
    const allocation = allocateCustomerPayment(allocationInput);

    if (allocation.totalAllocated === 0) {
      throw new Error(
        "No outstanding milestone balance is available for this payment",
      );
    }

    const payment = await tx.customerPayment.create({
      data: {
        tenantId: agreement.tenantId,
        agreementId: agreement.id,
        receivedAt: input.receivedAt,
        amount: new Prisma.Decimal(input.amount),
        reference: input.reference ?? undefined,
      },
    });

    await Promise.all(
      allocation.allocations.map((item) =>
        tx.customerPaymentAllocation.create({
          data: {
            paymentId: payment.id,
            milestoneId: item.milestoneId,
            amount: new Prisma.Decimal(item.amount),
            taxableBase: new Prisma.Decimal(item.taxableBase),
            gstAmount: new Prisma.Decimal(item.gstAmount),
            cgstAmount: new Prisma.Decimal(item.cgstAmount),
            sgstAmount: new Prisma.Decimal(item.sgstAmount),
            igstAmount: new Prisma.Decimal(item.igstAmount),
            overrideReason: input.overrideReason,
          },
        }),
      ),
    );

    for (const item of allocation.allocations) {
      const milestone = agreement.milestones.find(
        (candidate) => candidate.id === item.milestoneId,
      );
      if (!milestone) continue;

      const allocatedBase =
        milestone.allocations.reduce(
          (sum, previous) => sum + decimalToNumber(previous.taxableBase),
          0,
        ) + item.taxableBase;
      await tx.customerMilestone.update({
        where: { id: item.milestoneId },
        data: {
          status:
            allocatedBase >= decimalToNumber(milestone.baseAmount)
              ? "PAID"
              : "PARTIALLY_PAID",
        },
      });
    }

    const invoice = await tx.customerInvoice.create({
      data: {
        tenantId: agreement.tenantId,
        agreementId: agreement.id,
        projectId: agreement.projectId,
        paymentId: payment.id,
        invoiceNumber: `CF-${financialYear(input.receivedAt)}-${payment.id}`,
        financialYear: financialYear(input.receivedAt),
        issueDate: input.receivedAt,
        paymentReceiptDate: input.receivedAt,
        gstPeriod: gstPeriod(input.receivedAt),
        status: allocation.invoiceStatus,
        gstLiabilityPending: allocation.pendingGstLiability > 0,
        lines: {
          create: allocation.allocations.map((item) => ({
            milestoneId: item.milestoneId,
            taxableBase: new Prisma.Decimal(item.taxableBase),
            cgstAmount: new Prisma.Decimal(item.cgstAmount),
            sgstAmount: new Prisma.Decimal(item.sgstAmount),
            igstAmount: new Prisma.Decimal(item.igstAmount),
            totalGst: new Prisma.Decimal(item.gstAmount),
          })),
        },
      },
      include: { lines: true },
    });

    await postAccountingEntries(
      tx,
      customerPaymentPostings({
        tenantId: agreement.tenantId,
        projectId: agreement.projectId,
        paymentId: payment.id,
        cashReceived: input.amount,
        taxableBase: allocation.allocations.reduce(
          (sum, item) => sum + item.taxableBase,
          0,
        ),
        gstAmount: allocation.allocations.reduce(
          (sum, item) => sum + item.gstAmount,
          0,
        ),
      }),
    );

    return {
      paymentId: payment.id,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      status: invoice.status,
      gstLiabilityPending: invoice.gstLiabilityPending,
      pendingGstLiability: allocation.pendingGstLiability,
      totalAllocated: allocation.totalAllocated,
      remainingPayment: allocation.remainingPayment,
      allocations: allocation.allocations,
    };
  });
}

export async function createCustomerGstSettlement(
  prisma: Database,
  input: CreateCustomerGstSettlementInput,
) {
  return transact(prisma, async (tx) => {
    const agreement = await tx.customerAgreement.findUnique({
      where: { id: input.agreementId },
      include: {
        invoices: {
          where: { gstLiabilityPending: true },
          include: {
            lines: { select: { totalGst: true } },
            gstSettlements: { select: { amount: true } },
          },
          orderBy: [{ paymentReceiptDate: "asc" }, { id: "asc" }],
        },
      },
    });

    if (!agreement) {
      throw new Error(`Customer agreement not found: ${input.agreementId}`);
    }
    if (agreement.tenantId !== input.tenantId) {
      throw new Error(
        "Customer agreement does not belong to the requested tenant",
      );
    }

    const allocation = allocateCustomerGstSettlement(
      input.amount,
      agreement.invoices.map((invoice) => ({
        invoiceId: invoice.id,
        issueDate: invoice.paymentReceiptDate,
        gstLiability: invoice.lines.reduce(
          (sum, line) => sum + decimalToNumber(line.totalGst),
          0,
        ),
        settledAmount: invoice.gstSettlements.reduce(
          (sum, settlement) => sum + decimalToNumber(settlement.amount),
          0,
        ),
      })),
    );

    const payment = await tx.customerPayment.create({
      data: {
        tenantId: agreement.tenantId,
        agreementId: agreement.id,
        receivedAt: input.receivedAt,
        amount: new Prisma.Decimal(input.amount),
        reference: input.reference ?? undefined,
        paymentType: "GST_SETTLEMENT",
      },
    });

    await Promise.all(
      allocation.allocations.map((item) =>
        tx.customerGstSettlementAllocation.create({
          data: {
            paymentId: payment.id,
            invoiceId: item.invoiceId,
            amount: new Prisma.Decimal(item.amount),
          },
        }),
      ),
    );

    for (const item of allocation.allocations) {
      const invoice = agreement.invoices.find(
        (candidate) => candidate.id === item.invoiceId,
      );
      if (!invoice) continue;
      const invoiceGst = invoice.lines.reduce(
        (sum, line) => sum + decimalToNumber(line.totalGst),
        0,
      );
      const settled =
        invoice.gstSettlements.reduce(
          (sum, settlement) => sum + decimalToNumber(settlement.amount),
          0,
        ) + item.amount;
      if (settled >= invoiceGst) {
        await tx.customerInvoice.update({
          where: { id: invoice.id },
          data: { gstLiabilityPending: false, status: "COLLECTED" },
        });
      }
    }

    await postAccountingEntries(
      tx,
      customerGstSettlementPostings({
        tenantId: agreement.tenantId,
        projectId: agreement.projectId,
        paymentId: payment.id,
        cashReceived: input.amount,
      }),
    );

    return {
      paymentId: payment.id,
      paymentType: payment.paymentType,
      totalAllocated: allocation.totalAllocated,
      allocations: allocation.allocations,
    };
  });
}

export async function getCustomerAgreementBalance(
  prisma: Database,
  agreementId: string,
) {
  const agreement = await prisma.customerAgreement.findUnique({
    where: { id: agreementId },
    include: {
      milestones: {
        include: {
          allocations: { select: { taxableBase: true, gstAmount: true } },
        },
      },
      payments: { select: { amount: true } },
      invoices: {
        where: { gstLiabilityPending: true },
        select: {
          lines: { select: { totalGst: true } },
          gstSettlements: { select: { amount: true } },
        },
      },
    },
  });

  if (!agreement) {
    throw new Error(`Customer agreement not found: ${agreementId}`);
  }

  const milestoneBalances = agreement.milestones.map((milestone) => {
    const paidBase = milestone.allocations.reduce(
      (sum, allocation) => sum + decimalToNumber(allocation.taxableBase),
      0,
    );
    const pendingGst = milestone.allocations.reduce(
      (sum, allocation) => sum + decimalToNumber(allocation.gstAmount),
      0,
    );
    return {
      milestoneId: milestone.id,
      milestoneKey: milestone.milestoneKey,
      title: milestone.title,
      constructionStage: milestone.constructionStage,
      dueDate: milestone.dueDate,
      baseAmount: decimalToNumber(milestone.baseAmount),
      paidBase: Number(paidBase.toFixed(2)),
      baseOutstanding: Number(
        Math.max(0, decimalToNumber(milestone.baseAmount) - paidBase).toFixed(
          2,
        ),
      ),
      gstRecorded: Number(pendingGst.toFixed(2)),
      status: milestone.status,
    };
  });

  const pendingGstLiability = agreement.invoices.reduce(
    (sum, invoice) =>
      sum +
      invoice.lines.reduce(
        (lineSum, line) => lineSum + decimalToNumber(line.totalGst),
        0,
      ) -
      invoice.gstSettlements.reduce(
        (settledSum, settlement) =>
          settledSum + decimalToNumber(settlement.amount),
        0,
      ),
    0,
  );

  return {
    agreementId,
    totalContractValue: decimalToNumber(agreement.totalContractValue),
    totalReceived: Number(
      agreement.payments
        .reduce((sum, payment) => sum + decimalToNumber(payment.amount), 0)
        .toFixed(2),
    ),
    pendingGstLiability: Number(pendingGstLiability.toFixed(2)),
    pendingGstInvoiceCount: agreement.invoices.length,
    milestones: milestoneBalances,
  };
}
