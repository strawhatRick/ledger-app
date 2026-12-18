import type { Prisma, PrismaClient } from "@prisma/client";
export type Database = PrismaClient | Prisma.TransactionClient;

// Approval and the effect must commit or roll back together.
export function transact<T>(
  db: Database,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  return "$transaction" in db
    ? db.$transaction(work, { isolationLevel: "Serializable" })
    : work(db);
}
