import type { CostType, LedgerType, StagingStatus } from "./types";

export interface StagingEntry {
  id: string;
  projectId: string;
  partyId: string;
  vendorName: string;
  ledgerCategoryId: string;
  entryType: LedgerType;
  costType: CostType;
  amount: number;
  entryDate: Date;
  status: StagingStatus;
}
