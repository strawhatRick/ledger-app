import express from "express";
import {
  LedgerService,
  ProfitLossService,
  type StagingEntry,
} from "@ledger/engine";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/**
 * DB → Domain mapper
 * This is the ONLY place where we translate Prisma rows
 * into ledger-engine domain objects.
 */
function toDomainStagingEntry(db: any): StagingEntry {
  return {
    id: db.id,
    projectId: db.projectId,
    partyId: db.partyId,
    ledgerCategoryId: db.ledgerCategoryId,
    entryType: db.entryType as "EXPENSE" | "INCOME",
    amount: db.amount,
    entryDate: db.entryDate,
    status: db.status as "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED",
  };
}

/**
 * Repository adapter
 * Implements LedgerRepository contract
 */
const repo = {
  async saveStaging(e: StagingEntry): Promise<void> {
    await prisma.stagingEntry.upsert({
      where: { id: e.id },
      update: {
        status: e.status,
      },
      create: {
        id: e.id,
        projectId: e.projectId,
        partyId: e.partyId,
        ledgerCategoryId: e.ledgerCategoryId,
        entryType: e.entryType,
        amount: e.amount,
        entryDate: e.entryDate,
        status: e.status,
      },
    });
  },

  async getStagingById(id: string): Promise<StagingEntry | null> {
    const row = await prisma.stagingEntry.findUnique({
      where: { id },
    });

    return row ? toDomainStagingEntry(row) : null;
  },

  async moveToLedger(e: StagingEntry, postingBatchId: string): Promise<void> {
    await prisma.ledgerEntry.create({
      data: {
        id: e.id,
        projectId: e.projectId,
        partyId: e.partyId,
        ledgerCategoryId: e.ledgerCategoryId,
        entryType: e.entryType,
        amount: e.amount,
        entryDate: e.entryDate,

        // ✅ EXPLICIT RELATION CONNECT (THIS FIXES IT)
        postingBatch: {
          connect: { id: postingBatchId },
        },
      },
    });
  },

  async getLedgerEntries(projectId: string): Promise<StagingEntry[]> {
    const rows = await prisma.ledgerEntry.findMany({
      where: { projectId },
    });

    return rows.map((r) => ({
      id: r.id,
      projectId: r.projectId,
      partyId: r.partyId,
      ledgerCategoryId: r.ledgerCategoryId,
      entryType: r.entryType as "EXPENSE" | "INCOME",
      amount: r.amount,
      entryDate: r.entryDate,
      status: "APPROVED",
    }));
  },
};

const ledger = new LedgerService(repo);
const profitLoss = new ProfitLossService(repo);

const app = express();
app.use(express.json());

app.post("/staging", async (req, res) => {
  try {
    const payload = {
      ...req.body,
      entryDate: new Date(req.body.entryDate), // ✅ CRITICAL LINE
    };

    const entry = await ledger.createStagingEntry(payload);
    res.json(entry);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/staging/:id/submit", async (req, res) => {
  try {
    await ledger.submitEntry(req.params.id);
    res.json({ status: "SUBMITTED" });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/staging/:id/approve", async (req, res) => {
  try {
    const { postingBatchId } = req.body;

    if (!postingBatchId) {
      throw new Error("postingBatchId is required");
    }

    // 🔒 GUARANTEE: batch must exist in THIS DB connection
    const batch = await prisma.postingBatch.findUnique({
      where: { id: postingBatchId },
    });

    if (!batch) {
      throw new Error(
        `PostingBatch ${postingBatchId} does not exist in current DB`,
      );
    }

    await ledger.approveEntry(req.params.id, postingBatchId);

    res.json({
      status: "APPROVED",
      postingBatchId,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.get("/projects/:projectId/profit-loss", async (req, res) => {
  try {
    const result = await profitLoss.compute(req.params.projectId);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.post("/projects/:projectId/posting-batches", async (req, res) => {
  try {
    const batchId = `BATCH-${Date.now()}`;

    const batch = await prisma.postingBatch.create({
      data: {
        id: batchId,
        projectId: req.params.projectId,
        label: req.body.label || batchId,
      },
    });

    res.json(batch);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

app.listen(4000, () => {
  console.log("API running on 4000");
});
