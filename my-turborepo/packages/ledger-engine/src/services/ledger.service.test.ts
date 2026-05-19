import test from "node:test";
import assert from "node:assert/strict";
import { LedgerService } from "./ledger.service";
import {
  EntryAlreadyApprovedError,
  EntryNotFoundError,
  InvalidStagingStateError,
} from "../domain/errors";
import type { LedgerRepository } from "../ports/repository.port";
import type { StagingEntry } from "../domain/entities";

function makeEntry(overrides: Partial<StagingEntry> = {}): StagingEntry {
  return {
    id: "entry-1",
    projectId: "project-1",
    partyId: "party-1",
    vendorName: "Vendor 1",
    ledgerCategoryId: "MATERIALS",
    entryType: "EXPENSE",
    costType: "MATERIAL",
    amount: 1000,
    entryDate: new Date("2026-01-01"),
    status: "DRAFT",
    ...overrides,
  };
}

function makeRepo(partial: Partial<LedgerRepository>): LedgerRepository {
  return {
    async saveStaging() {
      return;
    },
    async getStagingById() {
      return null;
    },
    async approveSubmittedEntry() {
      return;
    },
    async getLedgerEntries() {
      return [];
    },
    ...partial,
  };
}

test("createStagingEntry persists DRAFT entry with generated id", async () => {
  let savedEntry: StagingEntry | undefined;

  const repo = makeRepo({
    async saveStaging(entry: StagingEntry) {
      savedEntry = entry;
    },
  });

  const service = new LedgerService(repo);
  const created = await service.createStagingEntry({
    projectId: "project-1",
    partyId: "party-1",
    vendorName: "Vendor 1",
    ledgerCategoryId: "MATERIALS",
    entryType: "EXPENSE",
    costType: "MATERIAL",
    amount: 500,
    entryDate: new Date("2026-01-01"),
  });

  assert.equal(created.status, "DRAFT");
  assert.ok(created.id.length > 0);
  assert.ok(savedEntry);
  assert.equal(savedEntry?.status, "DRAFT");
});

test("submitEntry transitions DRAFT to SUBMITTED", async () => {
  let savedStatus: StagingEntry["status"] | undefined;

  const repo = makeRepo({
    async getStagingById() {
      return makeEntry({ status: "DRAFT" });
    },
    async saveStaging(entry: StagingEntry) {
      savedStatus = entry.status;
    },
  });

  const service = new LedgerService(repo);
  await service.submitEntry("entry-1");
  assert.equal(savedStatus, "SUBMITTED");
});

test("submitEntry rejects non-DRAFT state", async () => {
  const repo = makeRepo({
    async getStagingById() {
      return makeEntry({ status: "SUBMITTED" });
    },
  });

  const service = new LedgerService(repo);

  await assert.rejects(
    async () => service.submitEntry("entry-1"),
    InvalidStagingStateError,
  );
});

test("approveEntry calls repository only for SUBMITTED entries", async () => {
  let approvedEntry: StagingEntry | undefined;
  let approvedBatchId: string | undefined;

  const repo = makeRepo({
    async getStagingById() {
      return makeEntry({ status: "SUBMITTED" });
    },
    async approveSubmittedEntry(entry: StagingEntry, postingBatchId: string) {
      approvedEntry = entry;
      approvedBatchId = postingBatchId;
    },
  });

  const service = new LedgerService(repo);
  await service.approveEntry("entry-1", "batch-1");

  assert.equal(approvedEntry?.id, "entry-1");
  assert.equal(approvedBatchId, "batch-1");
});

test("approveEntry rejects missing entry", async () => {
  const repo = makeRepo({
    async getStagingById() {
      return null;
    },
  });

  const service = new LedgerService(repo);

  await assert.rejects(async () => service.approveEntry("entry-1", "batch-1"), {
    name: EntryNotFoundError.name,
  });
});

test("approveEntry rejects already approved entries", async () => {
  const repo = makeRepo({
    async getStagingById() {
      return makeEntry({ status: "APPROVED" });
    },
  });

  const service = new LedgerService(repo);

  await assert.rejects(
    async () => service.approveEntry("entry-1", "batch-1"),
    EntryAlreadyApprovedError,
  );
});
