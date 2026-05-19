import { StagingEntry } from "../domain/entities";

export interface LedgerRepository {
  saveStaging(entry: StagingEntry): Promise<void>;
  getStagingById(id: string): Promise<StagingEntry | null>;
  approveSubmittedEntry(
    entry: StagingEntry,
    postingBatchId: string,
  ): Promise<void>;
  getLedgerEntries(projectId: string): Promise<StagingEntry[]>;
}
