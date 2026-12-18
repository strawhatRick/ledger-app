import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import { ProfitLossService } from "@ledger/engine";
import { PrismaClient } from "@prisma/client";
import { authRouter } from "./auth";
import { providers, type Providers } from "./providers";
import { protectedRoutes } from "./protected-routes";
import { createCloseOutWorkbook } from "./close-out-report";
import { createTallyXml } from "./tally-export";
import {
  createPrismaLedgerRepository,
  getCloseOutLedgerEntries,
  getProjectAccountingPostings,
} from "./prisma-repository";
import {
  getOperation,
  runIdempotentOperation,
} from "./async-operation-service";
import { getCustomerAgreementBalance } from "./customer-payment-service";
import { getStockBalance } from "./stock-service";
import { getVendorBalance } from "./vendor-payment-service";
import { toHttpError } from "./http-errors";
import { check, type Scope } from "./access";

export function createDefaultApp(
  db = new PrismaClient(),
  service: Providers = providers(),
) {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json());
  app.use(authRouter(db, service));
  app.use(protectedRoutes(db));
  const pnl = new ProfitLossService(createPrismaLedgerRepository(db));

  // Only reads explicitly delegated by protectedRoutes reach this router.
  app.get("/projects/:projectId/profit-loss", async (req, res) => {
    res.json(await pnl.compute(req.params.projectId));
  });
  app.get("/operations/:id", async (req, res) => {
    const operation = await getOperation(db, req.params.id);
    check(operation, 404, "Operation not found");
    res.json(operation);
  });
  app.get(
    "/projects/:projectId/stock/:stockItemId/locations/:locationId/balance",
    async (req, res) => {
      const { projectId, stockItemId, locationId } = req.params;
      res.json(await getStockBalance(db, projectId, stockItemId, locationId));
    },
  );
  app.get(
    "/projects/:projectId/vendors/:vendorId/balance",
    async (req, res) => {
      res.json(
        await getVendorBalance(
          db,
          res.locals.scope.tenantId,
          req.params.projectId,
          req.params.vendorId,
        ),
      );
    },
  );
  app.get("/customer-agreements/:agreementId/balance", async (req, res) => {
    res.json(await getCustomerAgreementBalance(db, req.params.agreementId));
  });
  for (const format of ["close-out.xlsx", "tally.xml"]) {
    app.get("/projects/:projectId/" + format, async (req, res) => {
      const { projectId, tenantId, actorId }: Scope = res.locals.scope;
      const xlsx = format === "close-out.xlsx";
      const build = async () => {
        if (!xlsx)
          return createTallyXml(
            projectId,
            await getProjectAccountingPostings(db, projectId),
          );
        const workbook = createCloseOutWorkbook(
          projectId,
          await getCloseOutLedgerEntries(db, projectId),
        );
        return Buffer.from(await workbook.xlsx.writeBuffer()).toString(
          "base64",
        );
      };
      const idempotencyKey = req.header("Idempotency-Key");
      const file = idempotencyKey
        ? (
            await runIdempotentOperation(
              db,
              {
                tenantId,
                projectId,
                actorId,
                idempotencyKey,
                operationType: xlsx ? "CLOSE_OUT_EXPORT" : "TALLY_EXPORT",
              },
              build,
            )
          ).result
        : await build();
      res.attachment(
        xlsx
          ? "close-out-" + projectId + ".xlsx"
          : "tally-" + projectId + ".xml",
      );
      res.type(
        xlsx
          ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          : "application/xml",
      );
      res.send(xlsx ? Buffer.from(file, "base64") : file);
    });
  }
  app.use(
    (error: unknown, _req: Request, res: Response, _next: NextFunction) => {
      void _next;
      const failure = toHttpError(error);
      res.status(failure.statusCode).json({ error: failure.message });
    },
  );
  return app;
}
