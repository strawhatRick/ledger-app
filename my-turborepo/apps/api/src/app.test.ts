import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import {
  LedgerService,
  PostingBatchNotFoundError,
  PostingBatchProjectMismatchError,
  ProfitLossService,
  type LedgerRepository,
  type StagingEntry,
} from "@ledger/engine";
import { createApp, type ApiAppDependencies } from "./app";
import type { CloseOutLedgerEntry } from "./prisma-repository";

type InMemoryState = {
  staging: Map<string, StagingEntry>;
  ledger: Map<string, StagingEntry>;
  batches: Map<string, { id: string; projectId: string; label: string }>;
};

function makeDeps(): ApiAppDependencies {
  const state: InMemoryState = {
    staging: new Map(),
    ledger: new Map(),
    batches: new Map(),
  };

  const repo: LedgerRepository = {
    async saveStaging(entry) {
      state.staging.set(entry.id, entry);
    },
    async getStagingById(id) {
      return state.staging.get(id) ?? null;
    },
    async approveSubmittedEntry(entry, postingBatchId) {
      const batch = state.batches.get(postingBatchId);
      if (!batch) {
        throw new PostingBatchNotFoundError(postingBatchId);
      }

      if (batch.projectId !== entry.projectId) {
        throw new PostingBatchProjectMismatchError(
          entry.projectId,
          batch.projectId,
        );
      }

      const current = state.staging.get(entry.id);
      if (!current) {
        throw new Error("staging entry not found");
      }

      state.staging.set(entry.id, { ...current, status: "APPROVED" });
      state.ledger.set(entry.id, { ...entry, status: "APPROVED" });
    },
    async getLedgerEntries(projectId) {
      return [...state.ledger.values()].filter(
        (entry) => entry.projectId === projectId,
      );
    },
  };

  const ledger = new LedgerService(repo);
  const profitLoss = new ProfitLossService(repo);

  return {
    ledger,
    profitLoss,
    async createPostingBatch(projectId, label) {
      const id = `BATCH-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
      const batch = { id, projectId, label: label ?? id };
      state.batches.set(id, batch);
      return batch;
    },
    async getCloseOutLedgerEntries(projectId): Promise<CloseOutLedgerEntry[]> {
      return [...state.ledger.values()]
        .filter((entry) => entry.projectId === projectId)
        .map((entry) => ({
          entryDate: entry.entryDate,
          partyId: entry.partyId,
          vendorName: entry.vendorName,
          ledgerCategoryId: entry.ledgerCategoryId,
          entryType: entry.entryType,
          costType: entry.costType,
          amount: entry.amount,
          postingBatchId:
            [...state.batches.values()].find(
              (batch) => batch.projectId === projectId,
            )?.id ?? "UNKNOWN_BATCH",
        }));
    },
  };
}

async function withServer(
  t: TestContext,
  deps: ApiAppDependencies,
  run: (baseUrl: string) => Promise<void>,
) {
  const app = createApp(deps);
  const server = app.listen(0, "127.0.0.1");

  try {
    await new Promise<void>((resolve, reject) => {
      server.once("listening", () => resolve());
      server.once("error", (error: NodeJS.ErrnoException) => {
        if (error.code === "EPERM") {
          t.skip("Sandbox does not allow opening local ports");
          resolve();
          return;
        }

        reject(error);
      });
    });

    if (!server.listening) {
      return;
    }

    const address = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${address.port}`;
    await run(baseUrl);
  } finally {
    if (server.listening) {
      await new Promise<void>((resolve) => {
        server.close(() => resolve());
      });
    }
  }
}

async function postJson(baseUrl: string, path: string, body: unknown) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  const payload = await response.json();
  return { response, payload };
}

test("staging to approval workflow updates profit-loss", async (t) => {
  await withServer(t, makeDeps(), async (baseUrl) => {
    const createResult = await postJson(baseUrl, "/staging", {
      projectId: "project-1",
      partyId: "party-1",
      vendorName: "ACME Cement",
      ledgerCategoryId: "MATERIALS",
      entryType: "EXPENSE",
      costType: "MATERIAL",
      amount: 1500,
      entryDate: "2026-04-01",
    });

    assert.equal(createResult.response.status, 200);
    const entryId = createResult.payload.id as string;
    assert.ok(entryId);

    const submitResult = await postJson(
      baseUrl,
      `/staging/${entryId}/submit`,
      {},
    );
    assert.equal(submitResult.response.status, 200);
    assert.equal(submitResult.payload.status, "SUBMITTED");

    const batchResult = await postJson(
      baseUrl,
      "/projects/project-1/posting-batches",
      { label: "Week 14" },
    );
    assert.equal(batchResult.response.status, 200);
    const batchId = batchResult.payload.id as string;

    const approveResult = await postJson(
      baseUrl,
      `/staging/${entryId}/approve`,
      {
        postingBatchId: batchId,
      },
    );
    assert.equal(approveResult.response.status, 200);
    assert.equal(approveResult.payload.status, "APPROVED");

    const pnlResponse = await fetch(
      `${baseUrl}/projects/project-1/profit-loss`,
    );
    const pnlPayload = await pnlResponse.json();

    assert.equal(pnlResponse.status, 200);
    assert.equal(pnlPayload.income, 0);
    assert.equal(pnlPayload.expense, 1500);
    assert.equal(pnlPayload.profit, -1500);
  });
});

test("customer GST declaration endpoint passes the immutable declaration payload", async (t) => {
  let received: unknown;
  const deps = {
    ...makeDeps(),
    createGstDeclaration: async (input: {
      agreementId: string;
      method: string;
      attachmentId?: string | null;
      confirmedAt: Date;
    }) => {
      received = input;
      return { id: "declaration-1", ...input, immutable: true };
    },
  };

  await withServer(t, deps, async (baseUrl) => {
    const response = await fetch(
      `${baseUrl}/customer-agreements/agreement-1/gst-declaration`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "X-Tenant-Id": "tenant-1",
        },
        body: JSON.stringify({
          method: "SIGNED_CUSTOMER_DECLARATION",
          attachmentId: "attachment-1",
          confirmedAt: "2026-12-17T10:00:00.000Z",
        }),
      },
    );
    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.immutable, true);
    assert.equal((received as { agreementId: string }).agreementId, "agreement-1");
    assert.equal((received as { tenantId: string }).tenantId, "tenant-1");
    assert.equal((received as { attachmentId: string }).attachmentId, "attachment-1");
  });
});

test("vendor invoice reconciliation endpoint requires tenant context", async (t) => {
  let received: unknown;
  const deps = {
    ...makeDeps(),
    reconcileVendorInvoice: async (input: { tenantId: string; invoiceId: string }) => {
      received = input;
      return { id: input.invoiceId, status: "RECONCILED" };
    },
  };

  await withServer(t, deps, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/vendor-invoices/invoice-1/reconcile`, {
      method: "POST",
      headers: { "X-Tenant-Id": "tenant-1" },
    });
    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.status, "RECONCILED");
    assert.deepEqual(received, { tenantId: "tenant-1", invoiceId: "invoice-1" });
  });
});

test("customer GST settlement endpoint passes tenant and payment details", async (t) => {
  let received: unknown;
  const deps = {
    ...makeDeps(),
    createCustomerGstSettlement: async (input: {
      agreementId: string;
      tenantId: string;
      amount: string;
      receivedAt: Date;
      reference: string | null;
    }) => {
      received = input;
      return { paymentType: "GST_SETTLEMENT", totalAllocated: 500 };
    },
  };

  await withServer(t, deps, async (baseUrl) => {
    const response = await fetch(
      `${baseUrl}/customer-agreements/agreement-1/gst-settlements`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "X-Tenant-Id": "tenant-1" },
        body: JSON.stringify({ amount: "500.00", reference: "GST-1" }),
      },
    );
    const payload = await response.json();

    assert.equal(response.status, 200);
    assert.equal(payload.paymentType, "GST_SETTLEMENT");
    assert.deepEqual(
      { agreementId: (received as { agreementId: string }).agreementId, tenantId: (received as { tenantId: string }).tenantId, amount: (received as { amount: string }).amount, reference: (received as { reference: string }).reference },
      { agreementId: "agreement-1", tenantId: "tenant-1", amount: "500.00", reference: "GST-1" },
    );
  });
});

test("approve rejects posting batch from another project", async (t) => {
  await withServer(t, makeDeps(), async (baseUrl) => {
    const created = await postJson(baseUrl, "/staging", {
      projectId: "project-a",
      partyId: "party-1",
      vendorName: "ACME Cement",
      ledgerCategoryId: "MATERIALS",
      entryType: "EXPENSE",
      amount: 800,
      entryDate: "2026-04-01",
    });

    const entryId = created.payload.id as string;
    await postJson(baseUrl, `/staging/${entryId}/submit`, {});

    const batchResult = await postJson(
      baseUrl,
      "/projects/project-b/posting-batches",
      {},
    );
    const wrongBatchId = batchResult.payload.id as string;

    const approveResult = await postJson(
      baseUrl,
      `/staging/${entryId}/approve`,
      {
        postingBatchId: wrongBatchId,
      },
    );

    assert.equal(approveResult.response.status, 422);
    assert.match(String(approveResult.payload.error), /project mismatch/i);
  });
});

test("close-out report responds with downloadable XLSX content", async (t) => {
  await withServer(t, makeDeps(), async (baseUrl) => {
    const created = await postJson(baseUrl, "/staging", {
      projectId: "project-2",
      partyId: "party-2",
      vendorName: "Steel Works",
      ledgerCategoryId: "LABOR",
      entryType: "EXPENSE",
      costType: "LABOR",
      amount: 4200,
      entryDate: "2026-04-02",
    });

    const entryId = created.payload.id as string;
    await postJson(baseUrl, `/staging/${entryId}/submit`, {});
    const batch = await postJson(
      baseUrl,
      "/projects/project-2/posting-batches",
      {},
    );
    await postJson(baseUrl, `/staging/${entryId}/approve`, {
      postingBatchId: batch.payload.id as string,
    });

    const response = await fetch(
      `${baseUrl}/projects/project-2/close-out.xlsx`,
    );
    assert.equal(response.status, 200);
    assert.equal(
      response.headers.get("content-type"),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );

    const fileBytes = new Uint8Array(await response.arrayBuffer());
    assert.ok(fileBytes.byteLength > 0);
  });
});
