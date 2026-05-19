export class LedgerDomainError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class EntryNotFoundError extends LedgerDomainError {
  constructor(entryId: string) {
    super(`Entry ${entryId} not found`, "ENTRY_NOT_FOUND");
  }
}

export class InvalidStagingStateError extends LedgerDomainError {
  constructor(expectedState: string, actualState: string) {
    super(
      `Invalid staging state. Expected ${expectedState}, received ${actualState}`,
      "INVALID_STAGING_STATE",
    );
  }
}

export class EntryAlreadyApprovedError extends LedgerDomainError {
  constructor(entryId: string) {
    super(`Entry ${entryId} is already approved`, "ENTRY_ALREADY_APPROVED");
  }
}

export class PostingBatchNotFoundError extends LedgerDomainError {
  constructor(batchId: string) {
    super(`PostingBatch ${batchId} does not exist`, "POSTING_BATCH_NOT_FOUND");
  }
}

export class PostingBatchProjectMismatchError extends LedgerDomainError {
  constructor(entryProjectId: string, batchProjectId: string) {
    super(
      `PostingBatch project mismatch. Entry project ${entryProjectId}, batch project ${batchProjectId}`,
      "POSTING_BATCH_PROJECT_MISMATCH",
    );
  }
}
