import type { CostType, EntryType, ProfitLossResult, StagingEntry } from "./types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000";

async function requestJson<T>(
  path: string,
  method: "GET" | "POST",
  body?: unknown,
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await response.text();
  const payload = text ? (JSON.parse(text) as unknown) : null;

  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "error" in payload
        ? String(payload.error)
        : "Request failed";
    throw new Error(message);
  }

  return payload as T;
}

export type CreateEntryInput = {
  projectId: string;
  partyId: string;
  vendorName: string;
  ledgerCategoryId: string;
  entryType: EntryType;
  costType: CostType;
  amount: number;
  entryDate: string;
};

export async function createAndSubmitEntry(input: CreateEntryInput) {
  const entry = await requestJson<StagingEntry>("/staging", "POST", input);
  await requestJson(`/staging/${entry.id}/submit`, "POST", {});
  return { ...entry, status: "SUBMITTED" as const };
}

export async function createPostingBatch(projectId: string, label: string) {
  return requestJson<{ id: string }>(
    `/projects/${encodeURIComponent(projectId)}/posting-batches`,
    "POST",
    { label },
  );
}

export async function approveEntry(entryId: string, postingBatchId: string) {
  return requestJson<{ status: "APPROVED"; postingBatchId: string }>(
    `/staging/${entryId}/approve`,
    "POST",
    { postingBatchId },
  );
}

export async function getProfitLoss(projectId: string) {
  return requestJson<ProfitLossResult>(
    `/projects/${encodeURIComponent(projectId)}/profit-loss`,
    "GET",
  );
}

export function closeOutUrl(projectId: string) {
  return `${API_BASE_URL}/projects/${encodeURIComponent(projectId)}/close-out.xlsx`;
}
