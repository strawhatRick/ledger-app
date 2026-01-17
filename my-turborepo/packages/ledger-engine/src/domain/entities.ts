export interface StagingEntry {
  id: string;
  projectId: string;
  partyId: string;
  ledgerCategoryId: string;
  entryType: "EXPENSE" | "INCOME";
  amount: number;
  entryDate: Date;
  status: "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";
}
