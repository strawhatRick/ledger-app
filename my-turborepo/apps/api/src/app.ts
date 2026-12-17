import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { LedgerService, ProfitLossService } from "@ledger/engine";
import { PrismaClient } from "@prisma/client";
import { createCloseOutWorkbook } from "./close-out-report";
import {
  createCustomerPayment,
  createCustomerGstSettlement,
  createGstDeclaration,
  getCustomerAgreementBalance,
} from "./customer-payment-service";
import {
  createVendorConsignment,
  createVendorPayment,
  getVendorBalance,
  reconcileVendorInvoice,
  receiveVendorInvoice,
} from "./vendor-payment-service";
import {
  adjustStock,
  consumeStock,
  createStockItem,
  createStockLocation,
  getStockBalance,
  receiveStock,
  returnStock,
  transferStock,
  wasteStock,
} from "./stock-service";
import {
  getOperation,
  runIdempotentOperation,
} from "./async-operation-service";
import { createTallyXml } from "./tally-export";
import { toHttpError, ValidationError } from "./http-errors";
import {
  createPostingBatch,
  createPrismaLedgerRepository,
  getCloseOutLedgerEntries,
  getProjectAccountingPostings,
  type CloseOutLedgerEntry,
} from "./prisma-repository";
import {
  parseApproveBody,
  parseCreatePostingBatchBody,
  parseCreateStagingPayload,
  parseCustomerPaymentBody,
  parseCustomerGstSettlementBody,
  parseGstDeclarationBody,
  parseEntryId,
  parseProjectId,
  parseVendorConsignmentBody,
  parseVendorInvoiceBody,
  parseVendorInvoiceId,
  parseVendorPaymentBody,
  parseStockConsumptionBody,
  parseStockItemBody,
  parseStockLocationBody,
  parseStockReceiptBody,
  parseStockAdjustmentBody,
  parseStockTransferBody,
} from "./validation";
import type { CustomerPaymentRequest } from "./validation";

type AsyncHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
) => Promise<void>;

function asyncHandler(handler: AsyncHandler) {
  return (req: Request, res: Response, next: NextFunction) => {
    void handler(req, res, next).catch(next);
  };
}

export type ApiAppDependencies = {
  ledger: LedgerService;
  profitLoss: ProfitLossService;
  createPostingBatch: (projectId: string, label?: string) => Promise<unknown>;
  getCloseOutLedgerEntries: (
    projectId: string,
  ) => Promise<CloseOutLedgerEntry[]>;
  createCustomerPayment?: (input: CustomerPaymentRequest) => Promise<unknown>;
  createCustomerGstSettlement?: (input: {
    agreementId: string;
    tenantId: string;
    amount: string;
    receivedAt: Date;
    reference: string | null;
  }) => Promise<unknown>;
  createGstDeclaration?: (input: {
    agreementId: string;
    tenantId?: string | null;
    method: string;
    attachmentId?: string | null;
    confirmedAt: Date;
  }) => Promise<unknown>;
  getCustomerAgreementBalance?: (agreementId: string) => Promise<unknown>;
  createVendorConsignment?: (input: ReturnType<typeof parseVendorConsignmentBody>) => Promise<unknown>;
  receiveVendorInvoice?: (input: ReturnType<typeof parseVendorInvoiceBody>) => Promise<unknown>;
  reconcileVendorInvoice?: (input: { tenantId: string; invoiceId: string }) => Promise<unknown>;
  createVendorPayment?: (input: ReturnType<typeof parseVendorPaymentBody>) => Promise<unknown>;
  getVendorBalance?: (tenantId: string, projectId: string, vendorId: string) => Promise<unknown>;
  createStockItem?: (input: ReturnType<typeof parseStockItemBody>) => Promise<unknown>;
  createStockLocation?: (input: ReturnType<typeof parseStockLocationBody>) => Promise<unknown>;
  receiveStock?: (input: ReturnType<typeof parseStockReceiptBody>) => Promise<unknown>;
  consumeStock?: (input: ReturnType<typeof parseStockConsumptionBody>) => Promise<unknown>;
  getStockBalance?: (projectId: string, stockItemId: string, locationId: string) => Promise<unknown>;
  transferStock?: (input: ReturnType<typeof parseStockTransferBody>) => Promise<unknown>;
  returnStock?: (input: ReturnType<typeof parseStockConsumptionBody>) => Promise<unknown>;
  wasteStock?: (input: ReturnType<typeof parseStockConsumptionBody>) => Promise<unknown>;
  adjustStock?: (input: ReturnType<typeof parseStockAdjustmentBody>) => Promise<unknown>;
  getOperation?: (id: string) => Promise<unknown>;
  getProjectAccountingPostings?: (projectId: string) => Promise<unknown[]>;
  runOperation?: <T>(
    input: { tenantId: string; operationType: string; idempotencyKey: string },
    handler: (operationId: string) => Promise<T>,
  ) => Promise<{ result: T }>;
};

async function runMutation<T>(
  req: Request,
  tenantId: string | undefined,
  operationType: string,
  handler: () => Promise<T>,
  runOperation?: ApiAppDependencies["runOperation"],
) {
  const idempotencyKey = req.header("Idempotency-Key");
  if (!idempotencyKey || !runOperation) return handler();
  if (!tenantId) {
    throw new ValidationError(
      "X-Tenant-Id is required when Idempotency-Key is provided",
    );
  }
  const result = await runOperation(
    { tenantId, operationType, idempotencyKey },
    handler,
  );
  return result.result;
}

export function createApp(deps: ApiAppDependencies) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Idempotency-Key, X-Tenant-Id",
    );

    if (req.method === "OPTIONS") {
      res.status(204).end();
      return;
    }

    next();
  });

  app.post(
    "/staging",
    asyncHandler(async (req, res) => {
      const payload = parseCreateStagingPayload(req.body);
      const entry = await deps.ledger.createStagingEntry(payload);
      res.json(entry);
    }),
  );

  app.post(
    "/staging/:id/submit",
    asyncHandler(async (req, res) => {
      const entryId = parseEntryId(req.params);
      await deps.ledger.submitEntry(entryId);
      res.json({ status: "SUBMITTED" });
    }),
  );

  app.post(
    "/staging/:id/approve",
    asyncHandler(async (req, res) => {
      const entryId = parseEntryId(req.params);
      const { postingBatchId } = parseApproveBody(req.body);
      await deps.ledger.approveEntry(entryId, postingBatchId);
      res.json({
        status: "APPROVED",
        postingBatchId,
      });
    }),
  );

  app.get(
    "/projects/:projectId/profit-loss",
    asyncHandler(async (req, res) => {
      const projectId = parseProjectId(req.params);
      const result = await deps.profitLoss.compute(projectId);
      res.json(result);
    }),
  );

  app.get(
    "/operations/:id",
    asyncHandler(async (req, res) => {
      if (!deps.getOperation) {
        res.status(501).json({ error: "Operation service is unavailable" });
        return;
      }
      const operationId = req.params.id;
      if (typeof operationId !== "string" || operationId.trim().length === 0) {
        res.status(400).json({ error: "operation id is required" });
        return;
      }
      const operation = await deps.getOperation(operationId);
      if (!operation) {
        res.status(404).json({ error: "Operation not found" });
        return;
      }
      res.json(operation);
    }),
  );

  app.post(
    "/stock/items",
    asyncHandler(async (req, res) => {
      if (!deps.createStockItem) {
        res.status(501).json({ error: "Stock item service is unavailable" });
        return;
      }
      const input = parseStockItemBody(req.body);
      res.json(
        await runMutation(
          req,
          input.tenantId,
          "STOCK_ITEM_CREATE",
          () => deps.createStockItem!(input),
          deps.runOperation,
        ),
      );
    }),
  );

  app.post(
    "/stock/locations",
    asyncHandler(async (req, res) => {
      if (!deps.createStockLocation) {
        res.status(501).json({ error: "Stock location service is unavailable" });
        return;
      }
      const input = parseStockLocationBody(req.body);
      res.json(
        await runMutation(
          req,
          req.header("X-Tenant-Id"),
          "STOCK_LOCATION_CREATE",
          () => deps.createStockLocation!(input),
          deps.runOperation,
        ),
      );
    }),
  );

  app.post(
    "/stock/receipts",
    asyncHandler(async (req, res) => {
      if (!deps.receiveStock) {
        res.status(501).json({ error: "Stock receipt service is unavailable" });
        return;
      }
      const input = parseStockReceiptBody(req.body);
      res.json(
        await runMutation(
          req,
          input.tenantId,
          "STOCK_RECEIPT_CREATE",
          () => deps.receiveStock!(input),
          deps.runOperation,
        ),
      );
    }),
  );

  app.post(
    "/stock/consumptions",
    asyncHandler(async (req, res) => {
      if (!deps.consumeStock) {
        res.status(501).json({ error: "Stock consumption service is unavailable" });
        return;
      }
      const input = parseStockConsumptionBody(req.body);
      res.json(
        await runMutation(
          req,
          req.header("X-Tenant-Id"),
          "STOCK_CONSUMPTION_CREATE",
          () => deps.consumeStock!(input),
          deps.runOperation,
        ),
      );
    }),
  );

  app.post(
    "/stock/transfers",
    asyncHandler(async (req, res) => {
      if (!deps.transferStock) {
        res.status(501).json({ error: "Stock transfer service is unavailable" });
        return;
      }
      const input = parseStockTransferBody(req.body);
      res.json(
        await runMutation(
          req,
          req.header("X-Tenant-Id"),
          "STOCK_TRANSFER_CREATE",
          () => deps.transferStock!(input),
          deps.runOperation,
        ),
      );
    }),
  );

  app.post(
    "/stock/returns",
    asyncHandler(async (req, res) => {
      if (!deps.returnStock) {
        res.status(501).json({ error: "Stock return service is unavailable" });
        return;
      }
      const input = parseStockConsumptionBody(req.body);
      res.json(
        await runMutation(
          req,
          req.header("X-Tenant-Id"),
          "STOCK_RETURN_CREATE",
          () => deps.returnStock!(input),
          deps.runOperation,
        ),
      );
    }),
  );

  app.post(
    "/stock/wastage",
    asyncHandler(async (req, res) => {
      if (!deps.wasteStock) {
        res.status(501).json({ error: "Stock wastage service is unavailable" });
        return;
      }
      const input = parseStockConsumptionBody(req.body);
      res.json(
        await runMutation(
          req,
          req.header("X-Tenant-Id"),
          "STOCK_WASTAGE_CREATE",
          () => deps.wasteStock!(input),
          deps.runOperation,
        ),
      );
    }),
  );

  app.post(
    "/stock/adjustments",
    asyncHandler(async (req, res) => {
      if (!deps.adjustStock) {
        res.status(501).json({ error: "Stock adjustment service is unavailable" });
        return;
      }
      const input = parseStockAdjustmentBody(req.body);
      res.json(
        await runMutation(
          req,
          req.header("X-Tenant-Id"),
          "STOCK_ADJUSTMENT_CREATE",
          () => deps.adjustStock!(input),
          deps.runOperation,
        ),
      );
    }),
  );

  app.get(
    "/projects/:projectId/stock/:stockItemId/locations/:locationId/balance",
    asyncHandler(async (req, res) => {
      if (!deps.getStockBalance) {
        res.status(501).json({ error: "Stock balance service is unavailable" });
        return;
      }
      const { projectId, stockItemId, locationId } = req.params;
      if (
        typeof projectId !== "string" ||
        typeof stockItemId !== "string" ||
        typeof locationId !== "string"
      ) {
        res.status(400).json({ error: "projectId, stockItemId, and locationId are required" });
        return;
      }
      res.json(await deps.getStockBalance(projectId, stockItemId, locationId));
    }),
  );

  app.post(
    "/vendor-consignments",
    asyncHandler(async (req, res) => {
      if (!deps.createVendorConsignment) {
        res.status(501).json({ error: "Vendor consignment service is unavailable" });
        return;
      }
      const input = parseVendorConsignmentBody(req.body);
      res.json(
        await runMutation(
          req,
          input.tenantId,
          "VENDOR_CONSIGNMENT_CREATE",
          () => deps.createVendorConsignment!(input),
          deps.runOperation,
        ),
      );
    }),
  );

  app.post(
    "/vendor-invoices",
    asyncHandler(async (req, res) => {
      if (!deps.receiveVendorInvoice) {
        res.status(501).json({ error: "Vendor invoice service is unavailable" });
        return;
      }
      const input = parseVendorInvoiceBody(req.body);
      res.json(
        await runMutation(
          req,
          req.header("X-Tenant-Id"),
          "VENDOR_INVOICE_CREATE",
          () => deps.receiveVendorInvoice!(input),
          deps.runOperation,
        ),
      );
    }),
  );

  app.post(
    "/vendor-invoices/:invoiceId/reconcile",
    asyncHandler(async (req, res) => {
      if (!deps.reconcileVendorInvoice) {
        res.status(501).json({ error: "Vendor invoice reconciliation service is unavailable" });
        return;
      }
      const tenantId = req.header("X-Tenant-Id");
      if (!tenantId || tenantId.trim().length === 0) {
        throw new ValidationError("X-Tenant-Id is required");
      }
      const invoiceId = parseVendorInvoiceId(req.params);
      res.json(
        await runMutation(
          req,
          tenantId,
          "VENDOR_INVOICE_RECONCILE",
          () => deps.reconcileVendorInvoice!({ tenantId, invoiceId }),
          deps.runOperation,
        ),
      );
    }),
  );

  app.post(
    "/vendor-payments",
    asyncHandler(async (req, res) => {
      if (!deps.createVendorPayment) {
        res.status(501).json({ error: "Vendor payment service is unavailable" });
        return;
      }
      const input = parseVendorPaymentBody(req.body);
      res.json(
        await runMutation(
          req,
          input.tenantId,
          "VENDOR_PAYMENT_CREATE",
          () => deps.createVendorPayment!(input),
          deps.runOperation,
        ),
      );
    }),
  );

  app.get(
    "/projects/:projectId/vendors/:vendorId/balance",
    asyncHandler(async (req, res) => {
      if (!deps.getVendorBalance) {
        res.status(501).json({ error: "Vendor balance service is unavailable" });
        return;
      }
      const tenantId = req.query.tenantId;
      if (typeof tenantId !== "string" || tenantId.trim().length === 0) {
        res.status(400).json({ error: "tenantId query parameter is required" });
        return;
      }
      const vendorId = req.params.vendorId;
      if (typeof vendorId !== "string" || vendorId.trim().length === 0) {
        res.status(400).json({ error: "vendorId is required" });
        return;
      }
      res.json(
        await deps.getVendorBalance(
          tenantId,
          parseProjectId(req.params),
          vendorId,
        ),
      );
    }),
  );

  app.post(
    "/customer-agreements/:agreementId/gst-settlements",
    asyncHandler(async (req, res) => {
      if (!deps.createCustomerGstSettlement) {
        res.status(501).json({ error: "Customer GST settlement service is unavailable" });
        return;
      }
      const agreementId = req.params.agreementId;
      const tenantId = req.header("X-Tenant-Id");
      if (typeof agreementId !== "string" || agreementId.trim().length === 0) {
        res.status(400).json({ error: "agreementId is required" });
        return;
      }
      if (!tenantId || tenantId.trim().length === 0) {
        throw new ValidationError("X-Tenant-Id is required");
      }
      const input = parseCustomerGstSettlementBody(req.body);
      res.json(
        await runMutation(
          req,
          tenantId,
          "CUSTOMER_GST_SETTLEMENT_CREATE",
          () => deps.createCustomerGstSettlement!({ agreementId, tenantId, ...input }),
          deps.runOperation,
        ),
      );
    }),
  );

  app.post(
    "/customer-agreements/:agreementId/gst-declaration",
    asyncHandler(async (req, res) => {
      if (!deps.createGstDeclaration) {
        res.status(501).json({ error: "GST declaration service is unavailable" });
        return;
      }
      const agreementId = req.params.agreementId;
      if (typeof agreementId !== "string" || agreementId.trim().length === 0) {
        res.status(400).json({ error: "agreementId is required" });
        return;
      }
      const input = parseGstDeclarationBody(req.body);
      const tenantId = req.header("X-Tenant-Id");
      res.json(
        await runMutation(
          req,
          tenantId,
          "GST_DECLARATION_CREATE",
          () => deps.createGstDeclaration!({ agreementId, tenantId, ...input }),
          deps.runOperation,
        ),
      );
    }),
  );

  app.post(
    "/customer-payments",
    asyncHandler(async (req, res) => {
      if (!deps.createCustomerPayment) {
        res.status(501).json({ error: "Customer payment service is unavailable" });
        return;
      }

      const input = parseCustomerPaymentBody(req.body);
      const payment = await runMutation(
        req,
        req.header("X-Tenant-Id"),
        "CUSTOMER_PAYMENT_CREATE",
        () => deps.createCustomerPayment!(input),
        deps.runOperation,
      );
      res.json(payment);
    }),
  );

  app.get(
    "/customer-agreements/:agreementId/balance",
    asyncHandler(async (req, res) => {
      if (!deps.getCustomerAgreementBalance) {
        res.status(501).json({ error: "Customer agreement service is unavailable" });
        return;
      }

      const agreementId = req.params.agreementId;
      if (!agreementId || typeof agreementId !== "string") {
        res.status(400).json({ error: "agreementId is required" });
        return;
      }

      res.json(await deps.getCustomerAgreementBalance(agreementId));
    }),
  );

  app.post(
    "/projects/:projectId/posting-batches",
    asyncHandler(async (req, res) => {
      const projectId = parseProjectId(req.params);
      const { label } = parseCreatePostingBatchBody(req.body);
      const batch = await deps.createPostingBatch(projectId, label);
      res.json(batch);
    }),
  );

  app.get(
    "/projects/:projectId/close-out.xlsx",
    asyncHandler(async (req, res) => {
      const projectId = parseProjectId(req.params);
      const entries = await deps.getCloseOutLedgerEntries(projectId);
      const createWorkbookBase64 = async () => {
        const workbook = createCloseOutWorkbook(projectId, entries);
        const buffer = await workbook.xlsx.writeBuffer();
        return Buffer.from(buffer).toString("base64");
      };
      const idempotencyKey = req.header("Idempotency-Key");
      const tenantId = req.query.tenantId ?? req.header("X-Tenant-Id");
      const encodedWorkbook = idempotencyKey
        ? await runMutation(
            req,
            typeof tenantId === "string" ? tenantId : undefined,
            "CLOSE_OUT_EXPORT",
            createWorkbookBase64,
            deps.runOperation,
          )
        : await createWorkbookBase64();

      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="close-out-${projectId}.xlsx"`,
      );

      res.end(Buffer.from(encodedWorkbook, "base64"));
    }),
  );

  app.get(
    "/projects/:projectId/tally.xml",
    asyncHandler(async (req, res) => {
      if (!deps.getProjectAccountingPostings) {
        res.status(501).json({ error: "Tally export service is unavailable" });
        return;
      }
      const projectId = parseProjectId(req.params);
      const postings = await deps.getProjectAccountingPostings(projectId);
      const createXml = () =>
        createTallyXml(
          projectId,
          postings as Parameters<typeof createTallyXml>[1],
        );
      const idempotencyKey = req.header("Idempotency-Key");
      const tenantId = req.query.tenantId ?? req.header("X-Tenant-Id");
      const xml = idempotencyKey
        ? await runMutation(
            req,
            typeof tenantId === "string" ? tenantId : undefined,
            "TALLY_EXPORT",
            async () => createXml(),
            deps.runOperation,
          )
        : createXml();

      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="tally-${projectId}.xml"`,
      );
      res.send(xml);
    }),
  );

  app.use(
    (error: unknown, _req: Request, res: Response, _next: NextFunction) => {
      void _next;
      const httpError = toHttpError(error);
      res.status(httpError.statusCode).json({ error: httpError.message });
    },
  );

  return app;
}

export function createDefaultApp(prismaClient?: PrismaClient) {
  const prisma = prismaClient ?? new PrismaClient();
  const repo = createPrismaLedgerRepository(prisma);

  return createApp({
    ledger: new LedgerService(repo),
    profitLoss: new ProfitLossService(repo),
    createPostingBatch: (projectId, label) =>
      createPostingBatch(prisma, projectId, label),
    getCloseOutLedgerEntries: (projectId) =>
      getCloseOutLedgerEntries(prisma, projectId),
    getProjectAccountingPostings: (projectId) =>
      getProjectAccountingPostings(prisma, projectId),
    createCustomerPayment: (input) => createCustomerPayment(prisma, input),
    createCustomerGstSettlement: (input) => createCustomerGstSettlement(prisma, input),
    createGstDeclaration: (input) => createGstDeclaration(prisma, input),
    getCustomerAgreementBalance: (agreementId) =>
      getCustomerAgreementBalance(prisma, agreementId),
    createVendorConsignment: (input) => createVendorConsignment(prisma, input),
    receiveVendorInvoice: (input) => receiveVendorInvoice(prisma, input),
    reconcileVendorInvoice: (input) => reconcileVendorInvoice(prisma, input),
    createVendorPayment: (input) => createVendorPayment(prisma, input),
    getVendorBalance: (tenantId, projectId, vendorId) =>
      getVendorBalance(prisma, tenantId, projectId, vendorId),
    createStockItem: (input) => createStockItem(prisma, input),
    createStockLocation: (input) => createStockLocation(prisma, input),
    receiveStock: (input) => receiveStock(prisma, input),
    consumeStock: (input) => consumeStock(prisma, input),
    getStockBalance: (projectId, stockItemId, locationId) =>
      getStockBalance(prisma, projectId, stockItemId, locationId),
    transferStock: (input) => transferStock(prisma, input),
    returnStock: (input) => returnStock(prisma, input),
    wasteStock: (input) => wasteStock(prisma, input),
    adjustStock: (input) => adjustStock(prisma, input),
    getOperation: (id) => getOperation(prisma, id),
    runOperation: (input, handler) =>
      runIdempotentOperation(prisma, input, handler),
  });
}
