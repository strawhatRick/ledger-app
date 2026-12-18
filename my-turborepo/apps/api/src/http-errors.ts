import {
  EntryAlreadyApprovedError,
  EntryNotFoundError,
  InvalidStagingStateError,
  PostingBatchNotFoundError,
  PostingBatchProjectMismatchError,
} from "@ledger/engine";
import { OperationInProgressError } from "./async-operation-service";
import {
  VendorInvoiceNotFoundError,
  VendorInvoiceReconciliationError,
} from "./vendor-payment-service";

export class HttpError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends HttpError {
  constructor(message: string) {
    super(400, message);
  }
}

export function toHttpError(error: unknown): HttpError {
  if (error instanceof HttpError) {
    return error;
  }

  if (error instanceof EntryNotFoundError) {
    return new HttpError(404, error.message);
  }

  if (error instanceof PostingBatchNotFoundError) {
    return new HttpError(404, error.message);
  }

  if (error instanceof EntryAlreadyApprovedError) {
    return new HttpError(409, error.message);
  }

  if (error instanceof InvalidStagingStateError) {
    return new HttpError(409, error.message);
  }

  if (error instanceof PostingBatchProjectMismatchError) {
    return new HttpError(422, error.message);
  }

  if (error instanceof OperationInProgressError) {
    return new HttpError(409, error.message);
  }

  if (error instanceof VendorInvoiceNotFoundError) {
    return new HttpError(404, error.message);
  }

  if (error instanceof VendorInvoiceReconciliationError) {
    return new HttpError(422, error.message);
  }

  if (
    error &&
    typeof error === "object" &&
    "code" in error &&
    ["P2034", "P2002", "P2025"].includes(String(error.code))
  )
    return new HttpError(
      409,
      "Record already exists or changed. Refresh and try again.",
    );
  return new HttpError(500, "Internal server error");
}
