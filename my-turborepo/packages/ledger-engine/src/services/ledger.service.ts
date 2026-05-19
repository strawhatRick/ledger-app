import { LedgerRepository } from "../ports/repository.port";
import { StagingEntry } from "../domain/entities";
import crypto from "crypto";
import {
  EntryAlreadyApprovedError,
  EntryNotFoundError,
  InvalidStagingStateError,
} from "../domain/errors";

export class LedgerService {
  constructor(private repo: LedgerRepository) {}

  async createStagingEntry(
    data: Omit<StagingEntry, "id" | "status">,
  ): Promise<StagingEntry> {
    const entry: StagingEntry = {
      ...data,
      id: crypto.randomUUID(),
      status: "DRAFT",
    };

    await this.repo.saveStaging(entry);
    return entry;
  }

  async approveEntry(id: string, postingBatchId: string) {
    const entry = await this.repo.getStagingById(id);
    if (!entry) {
      throw new EntryNotFoundError(id);
    }

    if (entry.status === "APPROVED") {
      throw new EntryAlreadyApprovedError(id);
    }

    if (entry.status !== "SUBMITTED") {
      throw new InvalidStagingStateError("SUBMITTED", entry.status);
    }

    await this.repo.approveSubmittedEntry(entry, postingBatchId);
  }

  async submitEntry(id: string) {
    const entry = await this.repo.getStagingById(id);
    if (!entry) {
      throw new EntryNotFoundError(id);
    }

    if (entry.status !== "DRAFT") {
      throw new InvalidStagingStateError("DRAFT", entry.status);
    }

    await this.repo.saveStaging({
      ...entry,
      status: "SUBMITTED",
    });
  }
}
