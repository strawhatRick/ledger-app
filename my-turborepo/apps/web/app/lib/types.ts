export type EntryType = "EXPENSE" | "INCOME";
export type CostType = "LABOR" | "MATERIAL" | "OTHER";
export type EntryStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";
export type Persona = "Owner" | "Accountant" | "Site Manager" | "Approver";

export type Tenant = {
  id: string;
  name: string;
};

export type Project = {
  id: string;
  name: string;
  code: string;
  tenantId: string;
  budget: number;
};

export type StagingEntry = {
  id: string;
  projectId: string;
  partyId: string;
  vendorName: string;
  ledgerCategoryId: string;
  entryType: EntryType;
  costType: CostType;
  amount: number;
  entryDate: string;
  status: EntryStatus;
};

export type LedgerRow = {
  id: string;
  date: string;
  project: string;
  vendor: string;
  category: string;
  entryType: EntryType;
  costType: string;
  amount: number;
  status: "APPROVED";
};

export type ApprovalRow = {
  id: string;
  submitter: string;
  role: string;
  project: string;
  category: string;
  vendor: string;
  amount: number;
  risk: "High Value" | "Standard";
  status: "SUBMITTED";
  notes: string;
  realEntryId?: string;
};

export type ProfitLossResult = {
  income: number;
  expense: number;
  profit: number;
};
