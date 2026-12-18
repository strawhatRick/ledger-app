-- Scope legacy ledger lookups by verified Project.id; never guess owners for orphaned rows.
CREATE INDEX "StagingEntry_projectId_status_idx" ON "StagingEntry"("projectId", "status");
CREATE INDEX "LedgerEntry_projectId_entryDate_idx" ON "LedgerEntry"("projectId", "entryDate");
