"use client";

import { FormEvent, startTransition, useState } from "react";
import styles from "./page.module.css";

type EntryType = "EXPENSE" | "INCOME";
type CostType = "LABOR" | "MATERIAL" | "OTHER";
type EntryStatus = "DRAFT" | "SUBMITTED" | "APPROVED" | "REJECTED";

type CreatedEntry = {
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

type ProfitLossResult = {
  income: number;
  expense: number;
  profit: number;
};

const API_BASE_URL =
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

  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload?.error ?? "Request failed");
  }

  return payload as T;
}

export default function Home() {
  const [projectId, setProjectId] = useState("project-1");
  const [partyId, setPartyId] = useState("party-1");
  const [vendorName, setVendorName] = useState("ACME Supplies");
  const [ledgerCategoryId, setLedgerCategoryId] = useState("MATERIALS");
  const [entryType, setEntryType] = useState<EntryType>("EXPENSE");
  const [costType, setCostType] = useState<CostType>("MATERIAL");
  const [amount, setAmount] = useState("1000");
  const [entryDate, setEntryDate] = useState("2026-04-18");
  const [postingBatchLabel, setPostingBatchLabel] = useState("Week 16");
  const [postingBatchId, setPostingBatchId] = useState("");
  const [entries, setEntries] = useState<CreatedEntry[]>([]);
  const [selectedEntryId, setSelectedEntryId] = useState("");
  const [profitLoss, setProfitLoss] = useState<ProfitLossResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Ready");

  async function onCreateEntry(event: FormEvent) {
    event.preventDefault();
    setBusy(true);

    try {
      const created = await requestJson<CreatedEntry>("/staging", "POST", {
        projectId,
        partyId,
        vendorName,
        ledgerCategoryId,
        entryType,
        costType,
        amount: Number(amount),
        entryDate,
      });

      startTransition(() => {
        setEntries((current) => [created, ...current]);
        setSelectedEntryId(created.id);
        setMessage(`Created staging entry ${created.id}`);
      });
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Failed to create staging entry",
      );
    } finally {
      setBusy(false);
    }
  }

  async function onSubmitSelectedEntry() {
    if (!selectedEntryId) {
      setMessage("Select an entry first");
      return;
    }

    setBusy(true);
    try {
      await requestJson(`/staging/${selectedEntryId}/submit`, "POST", {});
      startTransition(() => {
        setEntries((current) =>
          current.map((entry) =>
            entry.id === selectedEntryId
              ? { ...entry, status: "SUBMITTED" }
              : entry,
          ),
        );
        setMessage(`Submitted ${selectedEntryId}`);
      });
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Failed to submit entry",
      );
    } finally {
      setBusy(false);
    }
  }

  async function onCreatePostingBatch() {
    setBusy(true);
    try {
      const batch = await requestJson<{ id: string }>(
        `/projects/${encodeURIComponent(projectId)}/posting-batches`,
        "POST",
        { label: postingBatchLabel },
      );

      startTransition(() => {
        setPostingBatchId(batch.id);
        setMessage(`Created posting batch ${batch.id}`);
      });
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Failed to create posting batch",
      );
    } finally {
      setBusy(false);
    }
  }

  async function onApproveSelectedEntry() {
    if (!selectedEntryId) {
      setMessage("Select an entry first");
      return;
    }

    if (!postingBatchId) {
      setMessage("Create or paste a posting batch ID first");
      return;
    }

    setBusy(true);
    try {
      await requestJson(`/staging/${selectedEntryId}/approve`, "POST", {
        postingBatchId,
      });

      startTransition(() => {
        setEntries((current) =>
          current.map((entry) =>
            entry.id === selectedEntryId
              ? { ...entry, status: "APPROVED" }
              : entry,
          ),
        );
        setMessage(`Approved ${selectedEntryId}`);
      });
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Failed to approve entry",
      );
    } finally {
      setBusy(false);
    }
  }

  async function onLoadProfitLoss() {
    setBusy(true);
    try {
      const result = await requestJson<ProfitLossResult>(
        `/projects/${encodeURIComponent(projectId)}/profit-loss`,
        "GET",
      );
      startTransition(() => {
        setProfitLoss(result);
        setMessage(`Loaded project P&L for ${projectId}`);
      });
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Failed to load profit/loss",
      );
    } finally {
      setBusy(false);
    }
  }

  function onDownloadCloseOut() {
    const url = `${API_BASE_URL}/projects/${encodeURIComponent(projectId)}/close-out.xlsx`;
    window.open(url, "_blank", "noopener,noreferrer");
    setMessage(`Requested close-out workbook for ${projectId}`);
  }

  return (
    <main className={styles.page}>
      <section className={styles.hero}>
        <p className={styles.kicker}>Construction Ledger</p>
        <h1>Operational Control Panel</h1>
        <p>
          Create entries, run approvals, and export close-out workbooks against
          the live backend.
        </p>
        <p className={styles.statusLine}>
          <span>{busy ? "Working..." : "Idle"}</span>
          <span>{message}</span>
        </p>
      </section>

      <section className={styles.grid}>
        <article className={styles.card}>
          <h2>Create Staging Entry</h2>
          <form onSubmit={onCreateEntry} className={styles.form}>
            <label>
              Project ID
              <input
                value={projectId}
                onChange={(event) => setProjectId(event.target.value)}
              />
            </label>
            <label>
              Party ID
              <input
                value={partyId}
                onChange={(event) => setPartyId(event.target.value)}
              />
            </label>
            <label>
              Vendor Name
              <input
                value={vendorName}
                onChange={(event) => setVendorName(event.target.value)}
              />
            </label>
            <label>
              Category
              <input
                value={ledgerCategoryId}
                onChange={(event) => setLedgerCategoryId(event.target.value)}
              />
            </label>
            <label>
              Entry Type
              <select
                value={entryType}
                onChange={(event) =>
                  setEntryType(event.target.value as EntryType)
                }
              >
                <option value="EXPENSE">EXPENSE</option>
                <option value="INCOME">INCOME</option>
              </select>
            </label>
            <label>
              Cost Type
              <select
                value={costType}
                onChange={(event) =>
                  setCostType(event.target.value as CostType)
                }
              >
                <option value="MATERIAL">MATERIAL</option>
                <option value="LABOR">LABOR</option>
                <option value="OTHER">OTHER</option>
              </select>
            </label>
            <label>
              Amount
              <input
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
              />
            </label>
            <label>
              Entry Date
              <input
                type="date"
                value={entryDate}
                onChange={(event) => setEntryDate(event.target.value)}
              />
            </label>
            <button type="submit" disabled={busy}>
              Create Entry
            </button>
          </form>
        </article>

        <article className={styles.card}>
          <h2>Workflow Actions</h2>
          <label>
            Selected Entry
            <select
              value={selectedEntryId}
              onChange={(event) => setSelectedEntryId(event.target.value)}
            >
              <option value="">Choose an entry</option>
              {entries.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.id} · {entry.status}
                </option>
              ))}
            </select>
          </label>
          <label>
            Posting Batch Label
            <input
              value={postingBatchLabel}
              onChange={(event) => setPostingBatchLabel(event.target.value)}
            />
          </label>
          <div className={styles.actionRow}>
            <button
              type="button"
              disabled={busy}
              onClick={onCreatePostingBatch}
            >
              Create Batch
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onSubmitSelectedEntry}
            >
              Submit Entry
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onApproveSelectedEntry}
            >
              Approve Entry
            </button>
          </div>
          <label>
            Posting Batch ID
            <input
              value={postingBatchId}
              onChange={(event) => setPostingBatchId(event.target.value)}
            />
          </label>
        </article>

        <article className={styles.card}>
          <h2>Project Reporting</h2>
          <div className={styles.actionRow}>
            <button type="button" disabled={busy} onClick={onLoadProfitLoss}>
              Refresh Profit/Loss
            </button>
            <button type="button" disabled={busy} onClick={onDownloadCloseOut}>
              Download Close-Out XLSX
            </button>
          </div>
          {profitLoss ? (
            <div className={styles.metrics}>
              <p>
                <span>Income</span>
                <strong>{profitLoss.income.toLocaleString()}</strong>
              </p>
              <p>
                <span>Expense</span>
                <strong>{profitLoss.expense.toLocaleString()}</strong>
              </p>
              <p>
                <span>Profit</span>
                <strong>{profitLoss.profit.toLocaleString()}</strong>
              </p>
            </div>
          ) : (
            <p className={styles.empty}>Profit/loss data will appear here.</p>
          )}
        </article>
      </section>

      <section className={styles.tableWrap}>
        <h2>Recently Created Entries</h2>
        {entries.length === 0 ? (
          <p className={styles.empty}>
            No entries yet. Create one to start the workflow.
          </p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Status</th>
                <th>Project</th>
                <th>Vendor</th>
                <th>Type</th>
                <th>Cost Type</th>
                <th>Amount</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id}>
                  <td>{entry.id}</td>
                  <td>{entry.status}</td>
                  <td>{entry.projectId}</td>
                  <td>{entry.vendorName}</td>
                  <td>{entry.entryType}</td>
                  <td>{entry.costType}</td>
                  <td>{entry.amount.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </main>
  );
}
