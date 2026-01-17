import { LedgerRepository } from "../ports/repository.port";
import { StagingEntry } from "../domain/entities";
import crypto from "crypto";

export class LedgerService {
  constructor(private repo: LedgerRepository) {}

  async createStagingEntry(
    data: Omit<StagingEntry, "id" | "status">
  ): Promise<StagingEntry> {
    const entry: StagingEntry = {
      ...data,
      id: crypto.randomUUID(),
      status: "DRAFT"
    };

    await this.repo.saveStaging(entry);
    return entry;
  }

  async approveEntry(id: string, postingBatchId: string) {
  const entry = await this.repo.getStagingById(id);
  if (!entry) throw new Error("Entry not found");

  if (entry.status !== "SUBMITTED") {
    throw new Error("Only SUBMITTED entries can be approved");
  }

  await this.repo.moveToLedger(
    { ...entry, status: "APPROVED" },
    postingBatchId
  );
}

  async submitEntry(id: string) {
  const entry = await this.repo.getStagingById(id);
  if (!entry) throw new Error("Entry not found");

  if (entry.status !== "DRAFT") {
    throw new Error("Only DRAFT entries can be submitted");
  }

  await this.repo.saveStaging({
    ...entry,
    status: "SUBMITTED"
  });
}

}
