import { transact, type Database } from "./transaction";
import {
  EntryAlreadyApprovedError,
  EntryNotFoundError,
  InvalidStagingStateError,
  PostingBatchNotFoundError,
  PostingBatchProjectMismatchError,
  type LedgerRepository,
  type StagingEntry,
} from "@ledger/engine";
import { Prisma } from "@prisma/client";

function toDomainStagingEntry(db: {
  id: string;
  projectId: string;
  partyId: string;
  vendorName: string;
  ledgerCategoryId: string;
  entryType: string;
  costType: string;
  amount: number;
  entryDate: Date;
  status: string;
}): StagingEntry {
  return {
    id: db.id,
    projectId: db.projectId,
    partyId: db.partyId,
    vendorName: db.vendorName,
    ledgerCategoryId: db.ledgerCategoryId,
    entryType: db.entryType as StagingEntry["entryType"],
    costType: db.costType as StagingEntry["costType"],
    amount: db.amount,
    entryDate: db.entryDate,
    status: db.status as StagingEntry["status"],
  };
}

async function postingScope(prisma: Database, projectId: string) {
  const project = await prisma.project.findUniqueOrThrow({
    where: { id: projectId },
    select: { tenantId: true },
  });
  return { tenantId: project.tenantId, projectId };
}

export function createPrismaLedgerRepository(
  prisma: Database,
): LedgerRepository {
  return {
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
          vendorName: e.vendorName,
          ledgerCategoryId: e.ledgerCategoryId,
          entryType: e.entryType,
          costType: e.costType,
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

    async approveSubmittedEntry(
      e: StagingEntry,
      postingBatchId: string,
    ): Promise<void> {
      await transact(prisma, async (tx) => {
        const batch = await tx.postingBatch.findUnique({
          where: { id: postingBatchId },
        });

        if (!batch) {
          throw new PostingBatchNotFoundError(postingBatchId);
        }

        if (batch.projectId !== e.projectId) {
          throw new PostingBatchProjectMismatchError(
            e.projectId,
            batch.projectId,
          );
        }

        const statusUpdate = await tx.stagingEntry.updateMany({
          where: { id: e.id, status: "SUBMITTED" },
          data: { status: "APPROVED" },
        });

        if (statusUpdate.count !== 1) {
          const row = await tx.stagingEntry.findUnique({
            where: { id: e.id },
            select: { status: true },
          });

          if (!row) {
            throw new EntryNotFoundError(e.id);
          }

          if (row.status === "APPROVED") {
            throw new EntryAlreadyApprovedError(e.id);
          }

          throw new InvalidStagingStateError("SUBMITTED", row.status);
        }

        try {
          await tx.ledgerEntry.create({
            data: {
              id: e.id,
              projectId: e.projectId,
              partyId: e.partyId,
              vendorName: e.vendorName,
              ledgerCategoryId: e.ledgerCategoryId,
              entryType: e.entryType,
              costType: e.costType,
              amount: e.amount,
              entryDate: e.entryDate,
              postingBatch: {
                connect: { id: postingBatchId },
              },
            },
          });
        } catch (error: unknown) {
          if (error instanceof Prisma.PrismaClientKnownRequestError) {
            if (error.code === "P2002") {
              throw new EntryAlreadyApprovedError(e.id);
            }

            if (error.code === "P2025") {
              throw new PostingBatchNotFoundError(postingBatchId);
            }
          }

          throw error;
        }
      });
    },

    async getLedgerEntries(projectId: string): Promise<StagingEntry[]> {
      const [rows, postings] = await Promise.all([
        prisma.ledgerEntry.findMany({ where: { projectId } }),
        prisma.accountingPosting.findMany({
          where: {
            ...(await postingScope(prisma, projectId)),
            accountCode: { in: ["PROJECT_EXPENSE", "CUSTOMER_RECOVERY"] },
          },
          orderBy: { createdAt: "asc" },
        }),
      ]);

      const legacyEntries = rows.map((r) => ({
        id: r.id,
        projectId: r.projectId,
        partyId: r.partyId,
        vendorName: r.vendorName,
        ledgerCategoryId: r.ledgerCategoryId,
        entryType: r.entryType as StagingEntry["entryType"],
        costType: r.costType as StagingEntry["costType"],
        amount: r.amount,
        entryDate: r.entryDate,
        status: "APPROVED" as const,
      }));
      const accountingEntries = postings.map((posting) => ({
        id: `posting-${posting.id}`,
        projectId: posting.projectId,
        partyId: posting.sourceId,
        vendorName: posting.accountCode,
        ledgerCategoryId: posting.accountCode,
        entryType:
          posting.accountCode === "CUSTOMER_RECOVERY" ? "INCOME" : "EXPENSE",
        costType: "OTHER",
        amount: Number(posting.amount.toString()),
        entryDate: posting.createdAt,
        status: "APPROVED",
      })) as StagingEntry[];

      return [...legacyEntries, ...accountingEntries];
    },
  };
}

export type CloseOutLedgerEntry = {
  entryDate: Date;
  partyId: string;
  vendorName: string;
  ledgerCategoryId: string;
  entryType: StagingEntry["entryType"];
  costType: StagingEntry["costType"];
  amount: number;
  postingBatchId: string;
};

export async function getProjectAccountingPostings(
  prisma: Database,
  projectId: string,
) {
  const rows = await prisma.accountingPosting.findMany({
    where: { ...(await postingScope(prisma, projectId)) },
    orderBy: { createdAt: "asc" },
    select: {
      sourceId: true,
      sourceType: true,
      accountCode: true,
      entryType: true,
      amount: true,
      createdAt: true,
    },
  });
  return rows.map((row) => ({
    ...row,
    entryType: row.entryType as "DEBIT" | "CREDIT",
    amount: Number(row.amount.toString()),
  }));
}

export async function createPostingBatch(
  prisma: Database,
  projectId: string,
  label?: string,
) {
  const batchId = `BATCH-${crypto.randomUUID()}`;
  return prisma.postingBatch.create({
    data: {
      id: batchId,
      projectId,
      label: label ?? batchId,
    },
  });
}

export async function getCloseOutLedgerEntries(
  prisma: Database,
  projectId: string,
): Promise<CloseOutLedgerEntry[]> {
  const [rows, postings] = await Promise.all([
    prisma.ledgerEntry.findMany({
      where: { projectId },
      orderBy: { entryDate: "asc" },
      select: {
        entryDate: true,
        partyId: true,
        vendorName: true,
        ledgerCategoryId: true,
        entryType: true,
        costType: true,
        amount: true,
        postingBatchId: true,
      },
    }),
    prisma.accountingPosting.findMany({
      where: {
        ...(await postingScope(prisma, projectId)),
        accountCode: { in: ["PROJECT_EXPENSE", "CUSTOMER_RECOVERY"] },
      },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const legacyRows = rows.map((row) => ({
    ...row,
    entryType: row.entryType as StagingEntry["entryType"],
    costType: row.costType as StagingEntry["costType"],
  }));
  const accountingRows = postings.map((posting) => ({
    entryDate: posting.createdAt,
    partyId: posting.sourceId,
    vendorName: posting.accountCode,
    ledgerCategoryId: posting.accountCode,
    entryType: (posting.accountCode === "CUSTOMER_RECOVERY"
      ? "INCOME"
      : "EXPENSE") as StagingEntry["entryType"],
    costType: "OTHER" as StagingEntry["costType"],
    amount: Number(posting.amount.toString()),
    postingBatchId: `POSTING-${posting.id}`,
  }));

  return [...legacyRows, ...accountingRows].sort(
    (left, right) => left.entryDate.getTime() - right.entryDate.getTime(),
  );
}
