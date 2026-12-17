"use client";

import { createContext, ReactNode, useContext, useMemo, useState } from "react";
import { Alert, Snackbar } from "@mui/material";
import type { ApprovalRow, Persona, ProfitLossResult, StagingEntry } from "../lib/types";
import { approvalRows, personas, projects, tenants } from "../lib/mockData";

type Toast = {
  message: string;
  severity: "success" | "info" | "warning" | "error";
};

type AppStateValue = {
  tenantId: string;
  projectId: string;
  persona: Persona;
  signedIn: boolean;
  entries: StagingEntry[];
  approvals: ApprovalRow[];
  profitLoss: ProfitLossResult | null;
  postingBatchId: string;
  activeTenantName: string;
  activeProjectName: string;
  setTenantId: (value: string) => void;
  setProjectId: (value: string) => void;
  setPersona: (value: Persona) => void;
  signIn: () => void;
  addEntry: (entry: StagingEntry) => void;
  markApproved: (entryId: string, postingBatchId: string) => void;
  setProfitLoss: (value: ProfitLossResult | null) => void;
  setPostingBatchId: (value: string) => void;
  notify: (message: string, severity?: Toast["severity"]) => void;
  isOperationBusy: (key: string) => boolean;
  runOperation: <T>(key: string, operation: () => Promise<T>) => Promise<T>;
};

const AppStateContext = createContext<AppStateValue | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [tenantId, setTenantId] = useState(tenants[0]?.id ?? "guava");
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "project-alpha");
  const [persona, setPersona] = useState<Persona>(personas[1] ?? "Accountant");
  const [signedIn, setSignedIn] = useState(false);
  const [entries, setEntries] = useState<StagingEntry[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRow[]>(approvalRows);
  const [profitLoss, setProfitLoss] = useState<ProfitLossResult | null>(null);
  const [postingBatchId, setPostingBatchId] = useState("");
  const [toast, setToast] = useState<Toast | null>(null);
  const [busyOperations, setBusyOperations] = useState<Record<string, boolean>>({});

  const value = useMemo<AppStateValue>(() => {
    const tenant = tenants.find((item) => item.id === tenantId) ?? tenants[0];
    const project = projects.find((item) => item.id === projectId) ?? projects[0];

    return {
      tenantId,
      projectId,
      persona,
      signedIn,
      entries,
      approvals,
      profitLoss,
      postingBatchId,
      activeTenantName: tenant?.name ?? "Guava Construction Co.",
      activeProjectName: project?.name ?? "Project Alpha",
      setTenantId,
      setProjectId,
      setPersona,
      signIn: () => setSignedIn(true),
      addEntry: (entry) => {
        setEntries((current) => [entry, ...current]);
        setApprovals((current) => [
          {
            id: `REQ-${entry.id.slice(0, 8)}`,
            submitter: "Current User",
            role: persona,
            project: project?.name ?? entry.projectId,
            category: entry.ledgerCategoryId,
            vendor: entry.vendorName,
            amount: entry.amount,
            risk: entry.amount >= 100000 ? "High Value" : "Standard",
            status: "SUBMITTED",
            notes: "Submitted from the ConstructFinance UI-first workflow.",
            realEntryId: entry.id,
          },
          ...current,
        ]);
      },
      markApproved: (entryId, batchId) => {
        setEntries((current) =>
          current.map((entry) =>
            entry.id === entryId ? { ...entry, status: "APPROVED" } : entry,
          ),
        );
        setApprovals((current) =>
          current.filter((approval) => approval.realEntryId !== entryId),
        );
        setPostingBatchId(batchId);
      },
      setProfitLoss,
      setPostingBatchId,
      notify: (message, severity = "info") => setToast({ message, severity }),
      isOperationBusy: (key) => Boolean(busyOperations[key]),
      runOperation: async (key, operation) => {
        if (busyOperations[key]) {
          throw new Error("This operation is already in progress");
        }
        setBusyOperations((current) => ({ ...current, [key]: true }));
        try {
          return await operation();
        } finally {
          setBusyOperations((current) => {
            const next = { ...current };
            delete next[key];
            return next;
          });
        }
      },
    };
  }, [
    approvals,
    entries,
    persona,
    postingBatchId,
    profitLoss,
    projectId,
    signedIn,
    tenantId,
    busyOperations,
  ]);

  return (
    <AppStateContext.Provider value={value}>
      {children}
      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={4200}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        {toast ? (
          <Alert severity={toast.severity} variant="filled">
            {toast.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </AppStateContext.Provider>
  );
}

export function useAppState() {
  const value = useContext(AppStateContext);
  if (!value) {
    throw new Error("useAppState must be used within AppStateProvider");
  }
  return value;
}
