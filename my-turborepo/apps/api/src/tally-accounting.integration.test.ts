import test from "node:test";
import assert from "node:assert/strict";
import {
  PrismaClient,
  PropertyType,
} from "@prisma/client";
import { createCustomerGstSettlement, createCustomerPayment } from "./customer-payment-service";
import { getProjectAccountingPostings } from "./prisma-repository";
import { createTallyXml } from "./tally-export";

const prisma = new PrismaClient();
const databaseAvailable = Boolean(process.env.DATABASE_URL);

test("PostgreSQL customer payment and GST settlement export balanced Tally vouchers", {
  skip: !databaseAvailable && "DATABASE_URL is not configured",
}, async (t) => {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const tenantId = `tally-test-${suffix}`;
  const projectId = `tally-project-${suffix}`;
  const customerId = `tally-customer-${suffix}`;
  const agreementId = `tally-agreement-${suffix}`;
  const unitId = `tally-unit-${suffix}`;
  const agreementUnitId = `tally-agreement-unit-${suffix}`;
  const ruleId = `tally-rule-${suffix}`;
  const milestoneId = `tally-milestone-${suffix}`;
  const baseDate = new Date("2026-04-01T00:00:00.000Z");

  t.after(async () => {
    await prisma.accountingPosting.deleteMany({ where: { tenantId } });
    await prisma.customerGstSettlementAllocation.deleteMany({ where: { payment: { tenantId } } });
    await prisma.customerInvoiceLine.deleteMany({ where: { invoice: { tenantId } } });
    await prisma.customerInvoice.deleteMany({ where: { tenantId } });
    await prisma.customerPaymentAllocation.deleteMany({ where: { payment: { tenantId } } });
    await prisma.customerPayment.deleteMany({ where: { tenantId } });
    await prisma.customerMilestone.deleteMany({ where: { agreementId } });
    await prisma.gstRule.deleteMany({ where: { id: ruleId } });
    await prisma.agreementUnit.deleteMany({ where: { id: agreementUnitId } });
    await prisma.customerAgreement.deleteMany({ where: { id: agreementId } });
    await prisma.propertyUnit.deleteMany({ where: { id: unitId } });
    await prisma.customer.deleteMany({ where: { id: customerId } });
    await prisma.project.deleteMany({ where: { id: projectId } });
    await prisma.tenant.deleteMany({ where: { id: tenantId } });
    await prisma.$disconnect();
  });

  await prisma.tenant.create({ data: { id: tenantId, name: "Tally Integration", slug: tenantId } });
  await prisma.project.create({ data: { id: projectId, tenantId, name: "Tally Project", code: suffix } });
  await prisma.customer.create({ data: { id: customerId, tenantId, name: "Integration Customer" } });
  await prisma.propertyUnit.create({ data: { id: unitId, tenantId, projectId, code: suffix, type: PropertyType.FLAT } });
  await prisma.customerAgreement.create({
    data: {
      id: agreementId,
      tenantId,
      customerId,
      projectId,
      agreementReference: suffix,
      agreementDate: baseDate,
      status: "ACTIVE",
      totalContractValue: 100000,
      summary: { property: suffix },
      units: { create: { id: agreementUnitId, propertyUnitId: unitId, agreedValue: 100000 } },
    },
  });
  await prisma.gstRule.create({
    data: {
      id: ruleId,
      tenantId,
      key: suffix,
      taxableRate: 18,
      cgstRate: 9,
      sgstRate: 9,
      igstRate: 0,
      effectiveFrom: baseDate,
    },
  });
  await prisma.customerMilestone.create({
    data: {
      id: milestoneId,
      agreementId,
      agreementUnitId,
      gstRuleId: ruleId,
      milestoneKey: "BOOKING",
      title: "Booking",
      constructionStage: "Booking",
      stageOrder: 1,
      dueDate: baseDate,
      baseAmount: 1000,
    },
  });

  const first = await createCustomerPayment(prisma, {
    agreementId,
    amount: "118.00",
    receivedAt: new Date("2026-04-02T10:00:00.000Z"),
    reference: "RECEIPT-INT-1",
  });
  assert.equal(first.gstLiabilityPending, true);
  assert.equal(first.pendingGstLiability, 21.24);

  const settlement = await createCustomerGstSettlement(prisma, {
    agreementId,
    tenantId,
    amount: "21.24",
    receivedAt: new Date("2026-04-03T10:00:00.000Z"),
    reference: "GST-INT-1",
  });
  assert.equal(settlement.totalAllocated, 21.24);

  const invoice = await prisma.customerInvoice.findUniqueOrThrow({ where: { id: first.invoiceId } });
  assert.equal(invoice.gstLiabilityPending, false);
  assert.equal(invoice.status, "COLLECTED");

  const postings = await getProjectAccountingPostings(prisma, projectId);
  const xml = createTallyXml(projectId, postings);
  assert.equal((xml.match(/<VOUCHER /g) ?? []).length, 2);

  const sourceIds = [...new Set(postings.map((posting) => posting.sourceId))];
  assert.equal(sourceIds.length, 2);
  for (const sourceId of sourceIds) {
    const voucherPostings = postings.filter((posting) => posting.sourceId === sourceId);
    const signedTotal = voucherPostings.reduce(
      (sum, posting) => sum + (posting.entryType === "DEBIT" ? posting.amount : -posting.amount),
      0,
    );
    assert.equal(Number(signedTotal.toFixed(2)), 0, `voucher ${sourceId} must balance`);
    assert.ok(xml.includes(sourceId));
  }
  assert.match(xml, /<LEDGERNAME>OUTPUT_GST<\/LEDGERNAME>/);
  assert.match(xml, /<LEDGERNAME>CUSTOMER_GST_RECEIVABLE<\/LEDGERNAME>/);
});
