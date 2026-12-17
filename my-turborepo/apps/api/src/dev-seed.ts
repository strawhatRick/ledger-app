import { PrismaClient, PropertyType, TaxTreatment } from "@prisma/client";

const prisma = new PrismaClient();
const now = new Date();
const seedEffectiveFrom = new Date("2026-01-01T00:00:00.000Z");
const tenantId = "guava";
const projectId = "project-alpha";

async function main() {
  await prisma.tenant.upsert({
    where: { id: tenantId },
    update: { name: "Guava Construction Co.", slug: "guava" },
    create: { id: tenantId, name: "Guava Construction Co.", slug: "guava" },
  });

  await prisma.project.upsert({
    where: { id: projectId },
    update: { tenantId, name: "Project Alpha", code: "PRJ-ALPHA" },
    create: { id: projectId, tenantId, name: "Project Alpha", code: "PRJ-ALPHA" },
  });

  await prisma.customer.upsert({
    where: { id: "customer-alpha-demo" },
    update: { tenantId, name: "Aarav Mehta", email: "aarav@example.test" },
    create: {
      id: "customer-alpha-demo",
      tenantId,
      name: "Aarav Mehta",
      email: "aarav@example.test",
      phone: "+91 90000 00001",
    },
  });

  await prisma.vendor.upsert({
    where: { id: "vendor-apex-demo" },
    update: { tenantId, name: "Apex Steel Corp", taxTreatment: TaxTreatment.GST_APPLICABLE },
    create: {
      id: "vendor-apex-demo",
      tenantId,
      name: "Apex Steel Corp",
      taxTreatment: TaxTreatment.GST_APPLICABLE,
    },
  });

  await prisma.propertyUnit.upsert({
    where: { id: "unit-alpha-flat-101" },
    update: { tenantId, projectId, code: "ALPHA-FLAT-101", type: PropertyType.FLAT, floor: "1" },
    create: {
      id: "unit-alpha-flat-101",
      tenantId,
      projectId,
      code: "ALPHA-FLAT-101",
      type: PropertyType.FLAT,
      floor: "1",
    },
  });

  await prisma.gstRule.upsert({
    where: { tenantId_key_effectiveFrom: { tenantId, key: "RESIDENTIAL_FLAT_MILESTONE", effectiveFrom: seedEffectiveFrom } },
    update: { taxableRate: 0.05, cgstRate: 0.025, sgstRate: 0.025, igstRate: 0 },
    create: {
      id: "gst-rule-alpha-flat",
      tenantId,
      key: "RESIDENTIAL_FLAT_MILESTONE",
      taxableRate: 0.05,
      cgstRate: 0.025,
      sgstRate: 0.025,
      igstRate: 0,
      effectiveFrom: seedEffectiveFrom,
    },
  });

  const gstRule = await prisma.gstRule.findFirstOrThrow({
    where: { id: "gst-rule-alpha-flat" },
  });

  const agreement = await prisma.customerAgreement.upsert({
    where: { id: "agreement-alpha-demo" },
    update: {
      tenantId,
      customerId: "customer-alpha-demo",
      projectId,
      agreementReference: "AGR-ALPHA-101",
      status: "ACTIVE",
      totalContractValue: 10000000,
      summary: { units: ["ALPHA-FLAT-101"], note: "Development seed agreement" },
    },
    create: {
      id: "agreement-alpha-demo",
      tenantId,
      customerId: "customer-alpha-demo",
      projectId,
      agreementReference: "AGR-ALPHA-101",
      agreementDate: now,
      status: "ACTIVE",
      totalContractValue: 10000000,
      summary: { units: ["ALPHA-FLAT-101"], note: "Development seed agreement" },
    },
  });

  const agreementUnit = await prisma.agreementUnit.upsert({
    where: { agreementId_propertyUnitId: { agreementId: agreement.id, propertyUnitId: "unit-alpha-flat-101" } },
    update: { agreedValue: 10000000 },
    create: { agreementId: agreement.id, propertyUnitId: "unit-alpha-flat-101", agreedValue: 10000000 },
  });

  await prisma.gstDeclaration.upsert({
    where: { agreementId: agreement.id },
    update: { confirmedAt: now, method: "SIGNED_CUSTOMER_DECLARATION", immutable: true },
    create: {
      id: "gst-declaration-alpha-demo",
      agreementId: agreement.id,
      confirmedAt: now,
      method: "SIGNED_CUSTOMER_DECLARATION",
      immutable: true,
    },
  });

  await prisma.customerMilestone.upsert({
    where: { id: "milestone-alpha-booking" },
    update: { agreementId: agreement.id, agreementUnitId: agreementUnit.id, gstRuleId: gstRule.id, baseAmount: 1000000 },
    create: {
      id: "milestone-alpha-booking",
      agreementId: agreement.id,
      agreementUnitId: agreementUnit.id,
      gstRuleId: gstRule.id,
      milestoneKey: "BOOKING",
      title: "Booking",
      constructionStage: "Booking",
      stageOrder: 1,
      dueDate: new Date(now.getTime() - 86400000),
      baseAmount: 1000000,
    },
  });

  await prisma.customerMilestone.upsert({
    where: { id: "milestone-alpha-agreement" },
    update: { agreementId: agreement.id, agreementUnitId: agreementUnit.id, gstRuleId: gstRule.id, baseAmount: 2000000 },
    create: {
      id: "milestone-alpha-agreement",
      agreementId: agreement.id,
      agreementUnitId: agreementUnit.id,
      gstRuleId: gstRule.id,
      milestoneKey: "AGREEMENT",
      title: "Agreement payment",
      constructionStage: "Agreement",
      stageOrder: 2,
      dueDate: new Date(now.getTime() + 86400000 * 30),
      baseAmount: 2000000,
    },
  });

  await prisma.vendorConsignment.upsert({
    where: { projectId_reference: { projectId, reference: "CONS-ALPHA-001" } },
    update: { tenantId, vendorId: "vendor-apex-demo", liabilityAmount: 500000 },
    create: {
      id: "consignment-alpha-demo",
      tenantId,
      projectId,
      vendorId: "vendor-apex-demo",
      reference: "CONS-ALPHA-001",
      receivedAt: now,
      liabilityAmount: 500000,
    },
  });

  await prisma.stockItem.upsert({
    where: { tenantId_sku: { tenantId, sku: "CONC-001" } },
    update: { name: "Ready-mix concrete", unitOfMeasure: "m3" },
    create: {
      id: "stock-concrete-demo",
      tenantId,
      sku: "CONC-001",
      name: "Ready-mix concrete",
      unitOfMeasure: "m3",
    },
  });

  await prisma.stockLocation.upsert({
    where: { projectId_name: { projectId, name: "Alpha Main Yard" } },
    update: {},
    create: { id: "location-alpha-yard", projectId, name: "Alpha Main Yard" },
  });

  console.log(JSON.stringify({
    tenantId,
    projectId,
    agreementId: agreement.id,
    vendorId: "vendor-apex-demo",
    consignmentId: "consignment-alpha-demo",
    stockItemId: "stock-concrete-demo",
    locationId: "location-alpha-yard",
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
