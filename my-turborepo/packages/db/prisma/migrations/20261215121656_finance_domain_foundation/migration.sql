-- CreateEnum
CREATE TYPE "AgreementStatus" AS ENUM ('DRAFT', 'ACTIVE', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PropertyType" AS ENUM ('FLAT', 'GARAGE', 'COMMERCIAL');

-- CreateEnum
CREATE TYPE "MilestoneStatus" AS ENUM ('PLANNED', 'DUE', 'PARTIALLY_PAID', 'PAID');

-- CreateEnum
CREATE TYPE "TaxTreatment" AS ENUM ('GST_APPLICABLE', 'GST_NOT_APPLICABLE', 'GST_PENDING');

-- CreateEnum
CREATE TYPE "CustomerInvoiceStatus" AS ENUM ('GENERATED', 'GST_LIABILITY_PENDING', 'COLLECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "VendorInvoiceStatus" AS ENUM ('PENDING', 'RECEIVED', 'VERIFIED', 'RECONCILED');

-- CreateEnum
CREATE TYPE "ConsignmentStatus" AS ENUM ('RECEIVED', 'INVOICED', 'CLOSED');

-- CreateEnum
CREATE TYPE "AsyncOperationStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "StockMovementType" AS ENUM ('RECEIPT', 'TRANSFER', 'CONSUMPTION', 'RETURN', 'WASTAGE', 'ADJUSTMENT');

-- CreateTable
CREATE TABLE "Tenant" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TenantMembership" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "persona" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TenantMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Customer" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Customer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Vendor" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "taxTreatment" "TaxTreatment" NOT NULL DEFAULT 'GST_PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Vendor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PropertyUnit" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "type" "PropertyType" NOT NULL,
    "floor" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PropertyUnit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerAgreement" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "agreementReference" TEXT NOT NULL,
    "agreementDate" TIMESTAMP(3) NOT NULL,
    "status" "AgreementStatus" NOT NULL DEFAULT 'DRAFT',
    "totalContractValue" DECIMAL(18,2) NOT NULL,
    "summary" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomerAgreement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgreementUnit" (
    "id" TEXT NOT NULL,
    "agreementId" TEXT NOT NULL,
    "propertyUnitId" TEXT NOT NULL,
    "agreedValue" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "AgreementUnit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attachment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Attachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GstDeclaration" (
    "id" TEXT NOT NULL,
    "agreementId" TEXT NOT NULL,
    "confirmedAt" TIMESTAMP(3) NOT NULL,
    "method" TEXT NOT NULL,
    "attachmentId" TEXT,
    "immutable" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "GstDeclaration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GstRule" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "taxableRate" DECIMAL(8,4) NOT NULL,
    "cgstRate" DECIMAL(8,4) NOT NULL,
    "sgstRate" DECIMAL(8,4) NOT NULL,
    "igstRate" DECIMAL(8,4) NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "effectiveTo" TIMESTAMP(3),

    CONSTRAINT "GstRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerMilestone" (
    "id" TEXT NOT NULL,
    "agreementId" TEXT NOT NULL,
    "agreementUnitId" TEXT NOT NULL,
    "gstRuleId" TEXT NOT NULL,
    "milestoneKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "constructionStage" TEXT NOT NULL,
    "stageOrder" INTEGER NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "baseAmount" DECIMAL(18,2) NOT NULL,
    "status" "MilestoneStatus" NOT NULL DEFAULT 'PLANNED',

    CONSTRAINT "CustomerMilestone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerPayment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "agreementId" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "reference" TEXT,
    "status" TEXT NOT NULL DEFAULT 'RECEIVED',

    CONSTRAINT "CustomerPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerPaymentAllocation" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "milestoneId" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "taxableBase" DECIMAL(18,2) NOT NULL,
    "gstAmount" DECIMAL(18,2) NOT NULL,
    "cgstAmount" DECIMAL(18,2) NOT NULL,
    "sgstAmount" DECIMAL(18,2) NOT NULL,
    "igstAmount" DECIMAL(18,2) NOT NULL,
    "overrideReason" TEXT,

    CONSTRAINT "CustomerPaymentAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerInvoice" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "agreementId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "financialYear" TEXT NOT NULL,
    "issueDate" TIMESTAMP(3) NOT NULL,
    "paymentReceiptDate" TIMESTAMP(3) NOT NULL,
    "gstPeriod" TEXT NOT NULL,
    "status" "CustomerInvoiceStatus" NOT NULL DEFAULT 'GENERATED',
    "gstLiabilityPending" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "CustomerInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomerInvoiceLine" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "milestoneId" TEXT NOT NULL,
    "taxableBase" DECIMAL(18,2) NOT NULL,
    "cgstAmount" DECIMAL(18,2) NOT NULL,
    "sgstAmount" DECIMAL(18,2) NOT NULL,
    "igstAmount" DECIMAL(18,2) NOT NULL,
    "totalGst" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "CustomerInvoiceLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorConsignment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "status" "ConsignmentStatus" NOT NULL DEFAULT 'RECEIVED',

    CONSTRAINT "VendorConsignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorInvoice" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "consignmentId" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "invoiceDate" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "taxTreatment" "TaxTreatment" NOT NULL,
    "taxableBase" DECIMAL(18,2) NOT NULL,
    "cgstAmount" DECIMAL(18,2) NOT NULL,
    "sgstAmount" DECIMAL(18,2) NOT NULL,
    "igstAmount" DECIMAL(18,2) NOT NULL,
    "totalAmount" DECIMAL(18,2) NOT NULL,
    "status" "VendorInvoiceStatus" NOT NULL DEFAULT 'RECEIVED',

    CONSTRAINT "VendorInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorPayment" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "paidAt" TIMESTAMP(3) NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "reference" TEXT,

    CONSTRAINT "VendorPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VendorPaymentAllocation" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "consignmentId" TEXT NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "unbilledLiability" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "VendorPaymentAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockItem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sku" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "unitOfMeasure" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockLocation" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "StockLocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockReceiptLayer" (
    "id" TEXT NOT NULL,
    "stockItemId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "consignmentId" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "quantityReceived" DECIMAL(18,3) NOT NULL,
    "quantityRemaining" DECIMAL(18,3) NOT NULL,
    "unitCost" DECIMAL(18,2) NOT NULL,

    CONSTRAINT "StockReceiptLayer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "stockItemId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "type" "StockMovementType" NOT NULL,
    "quantity" DECIMAL(18,3) NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "approvedBy" TEXT,
    "reference" TEXT,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AsyncOperation" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "operationType" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" "AsyncOperationStatus" NOT NULL DEFAULT 'QUEUED',
    "resultReference" TEXT,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AsyncOperation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actorId" TEXT,
    "payload" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_slug_key" ON "Tenant"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "TenantMembership_userId_idx" ON "TenantMembership"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "TenantMembership_tenantId_userId_key" ON "TenantMembership"("tenantId", "userId");

-- CreateIndex
CREATE INDEX "Project_tenantId_idx" ON "Project"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "Project_tenantId_code_key" ON "Project"("tenantId", "code");

-- CreateIndex
CREATE INDEX "Customer_tenantId_name_idx" ON "Customer"("tenantId", "name");

-- CreateIndex
CREATE INDEX "Vendor_tenantId_name_idx" ON "Vendor"("tenantId", "name");

-- CreateIndex
CREATE INDEX "PropertyUnit_tenantId_projectId_idx" ON "PropertyUnit"("tenantId", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "PropertyUnit_projectId_code_key" ON "PropertyUnit"("projectId", "code");

-- CreateIndex
CREATE INDEX "CustomerAgreement_tenantId_customerId_idx" ON "CustomerAgreement"("tenantId", "customerId");

-- CreateIndex
CREATE INDEX "CustomerAgreement_projectId_idx" ON "CustomerAgreement"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerAgreement_tenantId_agreementReference_key" ON "CustomerAgreement"("tenantId", "agreementReference");

-- CreateIndex
CREATE UNIQUE INDEX "AgreementUnit_agreementId_propertyUnitId_key" ON "AgreementUnit"("agreementId", "propertyUnitId");

-- CreateIndex
CREATE INDEX "Attachment_tenantId_entityType_entityId_idx" ON "Attachment"("tenantId", "entityType", "entityId");

-- CreateIndex
CREATE UNIQUE INDEX "GstDeclaration_agreementId_key" ON "GstDeclaration"("agreementId");

-- CreateIndex
CREATE INDEX "GstDeclaration_attachmentId_idx" ON "GstDeclaration"("attachmentId");

-- CreateIndex
CREATE INDEX "GstRule_tenantId_key_idx" ON "GstRule"("tenantId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "GstRule_tenantId_key_effectiveFrom_key" ON "GstRule"("tenantId", "key", "effectiveFrom");

-- CreateIndex
CREATE INDEX "CustomerMilestone_agreementId_dueDate_stageOrder_idx" ON "CustomerMilestone"("agreementId", "dueDate", "stageOrder");

-- CreateIndex
CREATE INDEX "CustomerMilestone_agreementUnitId_idx" ON "CustomerMilestone"("agreementUnitId");

-- CreateIndex
CREATE INDEX "CustomerPayment_tenantId_agreementId_receivedAt_idx" ON "CustomerPayment"("tenantId", "agreementId", "receivedAt");

-- CreateIndex
CREATE INDEX "CustomerPaymentAllocation_milestoneId_idx" ON "CustomerPaymentAllocation"("milestoneId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerPaymentAllocation_paymentId_milestoneId_key" ON "CustomerPaymentAllocation"("paymentId", "milestoneId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerInvoice_paymentId_key" ON "CustomerInvoice"("paymentId");

-- CreateIndex
CREATE INDEX "CustomerInvoice_tenantId_agreementId_idx" ON "CustomerInvoice"("tenantId", "agreementId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerInvoice_tenantId_projectId_financialYear_invoiceNum_key" ON "CustomerInvoice"("tenantId", "projectId", "financialYear", "invoiceNumber");

-- CreateIndex
CREATE UNIQUE INDEX "CustomerInvoiceLine_invoiceId_milestoneId_key" ON "CustomerInvoiceLine"("invoiceId", "milestoneId");

-- CreateIndex
CREATE INDEX "VendorConsignment_tenantId_vendorId_projectId_idx" ON "VendorConsignment"("tenantId", "vendorId", "projectId");

-- CreateIndex
CREATE UNIQUE INDEX "VendorConsignment_projectId_reference_key" ON "VendorConsignment"("projectId", "reference");

-- CreateIndex
CREATE UNIQUE INDEX "VendorInvoice_consignmentId_key" ON "VendorInvoice"("consignmentId");

-- CreateIndex
CREATE INDEX "VendorInvoice_tenantId_vendorId_idx" ON "VendorInvoice"("tenantId", "vendorId");

-- CreateIndex
CREATE UNIQUE INDEX "VendorInvoice_tenantId_vendorId_invoiceNumber_key" ON "VendorInvoice"("tenantId", "vendorId", "invoiceNumber");

-- CreateIndex
CREATE INDEX "VendorPayment_tenantId_vendorId_projectId_paidAt_idx" ON "VendorPayment"("tenantId", "vendorId", "projectId", "paidAt");

-- CreateIndex
CREATE INDEX "VendorPaymentAllocation_consignmentId_idx" ON "VendorPaymentAllocation"("consignmentId");

-- CreateIndex
CREATE UNIQUE INDEX "VendorPaymentAllocation_paymentId_consignmentId_key" ON "VendorPaymentAllocation"("paymentId", "consignmentId");

-- CreateIndex
CREATE UNIQUE INDEX "StockItem_tenantId_sku_key" ON "StockItem"("tenantId", "sku");

-- CreateIndex
CREATE UNIQUE INDEX "StockLocation_projectId_name_key" ON "StockLocation"("projectId", "name");

-- CreateIndex
CREATE INDEX "StockReceiptLayer_stockItemId_locationId_receivedAt_idx" ON "StockReceiptLayer"("stockItemId", "locationId", "receivedAt");

-- CreateIndex
CREATE INDEX "StockMovement_projectId_stockItemId_occurredAt_idx" ON "StockMovement"("projectId", "stockItemId", "occurredAt");

-- CreateIndex
CREATE INDEX "AsyncOperation_tenantId_status_createdAt_idx" ON "AsyncOperation"("tenantId", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AsyncOperation_tenantId_operationType_idempotencyKey_key" ON "AsyncOperation"("tenantId", "operationType", "idempotencyKey");

-- CreateIndex
CREATE INDEX "AuditEvent_tenantId_entityType_entityId_createdAt_idx" ON "AuditEvent"("tenantId", "entityType", "entityId", "createdAt");

-- AddForeignKey
ALTER TABLE "TenantMembership" ADD CONSTRAINT "TenantMembership_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TenantMembership" ADD CONSTRAINT "TenantMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vendor" ADD CONSTRAINT "Vendor_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PropertyUnit" ADD CONSTRAINT "PropertyUnit_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerAgreement" ADD CONSTRAINT "CustomerAgreement_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerAgreement" ADD CONSTRAINT "CustomerAgreement_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerAgreement" ADD CONSTRAINT "CustomerAgreement_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgreementUnit" ADD CONSTRAINT "AgreementUnit_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "CustomerAgreement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgreementUnit" ADD CONSTRAINT "AgreementUnit_propertyUnitId_fkey" FOREIGN KEY ("propertyUnitId") REFERENCES "PropertyUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GstDeclaration" ADD CONSTRAINT "GstDeclaration_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "CustomerAgreement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GstRule" ADD CONSTRAINT "GstRule_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerMilestone" ADD CONSTRAINT "CustomerMilestone_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "CustomerAgreement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerMilestone" ADD CONSTRAINT "CustomerMilestone_agreementUnitId_fkey" FOREIGN KEY ("agreementUnitId") REFERENCES "AgreementUnit"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerMilestone" ADD CONSTRAINT "CustomerMilestone_gstRuleId_fkey" FOREIGN KEY ("gstRuleId") REFERENCES "GstRule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerPayment" ADD CONSTRAINT "CustomerPayment_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "CustomerAgreement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerPaymentAllocation" ADD CONSTRAINT "CustomerPaymentAllocation_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "CustomerPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerPaymentAllocation" ADD CONSTRAINT "CustomerPaymentAllocation_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "CustomerMilestone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerInvoice" ADD CONSTRAINT "CustomerInvoice_agreementId_fkey" FOREIGN KEY ("agreementId") REFERENCES "CustomerAgreement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerInvoice" ADD CONSTRAINT "CustomerInvoice_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "CustomerPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerInvoiceLine" ADD CONSTRAINT "CustomerInvoiceLine_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "CustomerInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomerInvoiceLine" ADD CONSTRAINT "CustomerInvoiceLine_milestoneId_fkey" FOREIGN KEY ("milestoneId") REFERENCES "CustomerMilestone"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorConsignment" ADD CONSTRAINT "VendorConsignment_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorConsignment" ADD CONSTRAINT "VendorConsignment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorInvoice" ADD CONSTRAINT "VendorInvoice_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorInvoice" ADD CONSTRAINT "VendorInvoice_consignmentId_fkey" FOREIGN KEY ("consignmentId") REFERENCES "VendorConsignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorPayment" ADD CONSTRAINT "VendorPayment_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorPayment" ADD CONSTRAINT "VendorPayment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorPaymentAllocation" ADD CONSTRAINT "VendorPaymentAllocation_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "VendorPayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VendorPaymentAllocation" ADD CONSTRAINT "VendorPaymentAllocation_consignmentId_fkey" FOREIGN KEY ("consignmentId") REFERENCES "VendorConsignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockLocation" ADD CONSTRAINT "StockLocation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockReceiptLayer" ADD CONSTRAINT "StockReceiptLayer_stockItemId_fkey" FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockReceiptLayer" ADD CONSTRAINT "StockReceiptLayer_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "StockLocation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockReceiptLayer" ADD CONSTRAINT "StockReceiptLayer_consignmentId_fkey" FOREIGN KEY ("consignmentId") REFERENCES "VendorConsignment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_stockItemId_fkey" FOREIGN KEY ("stockItemId") REFERENCES "StockItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "StockLocation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AsyncOperation" ADD CONSTRAINT "AsyncOperation_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditEvent" ADD CONSTRAINT "AuditEvent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
