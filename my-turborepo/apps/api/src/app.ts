import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { LedgerService, ProfitLossService } from "@ledger/engine";
import { PrismaClient } from "@prisma/client";
import { createCloseOutWorkbook } from "./close-out-report";
import { toHttpError } from "./http-errors";
import {
  createPostingBatch,
  createPrismaLedgerRepository,
  getCloseOutLedgerEntries,
  type CloseOutLedgerEntry,
} from "./prisma-repository";
import {
  parseApproveBody,
  parseCreatePostingBatchBody,
  parseCreateStagingPayload,
  parseEntryId,
  parseProjectId,
} from "./validation";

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
};

export function createApp(deps: ApiAppDependencies) {
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");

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
      const workbook = createCloseOutWorkbook(projectId, entries);

      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="close-out-${projectId}.xlsx"`,
      );

      await workbook.xlsx.write(res);
      res.end();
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
  });
}
