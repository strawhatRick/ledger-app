"use client";
import {
  createContext,
  useState,
  useCallback,
  useEffect,
  useRef,
  useContext,
  type ReactNode,
} from "react";
import { Alert, Snackbar, Button, LinearProgress } from "@mui/material";
import { usePathname, useRouter } from "next/navigation";
import { requestJson, selectWorkspace, selectedWorkspace } from "../lib/api";
import type { Persona, ProfitLossResult } from "../lib/types";

export const labels = {
  OWNER: "Owner",
  ACCOUNTANT: "Accountant",
  SITE_MANAGER: "Site Manager",
  APPROVER: "Approver",
} as const;
export type Role = keyof typeof labels;
type Project = { id: string; code: string; name: string; role: Role };
type Tenant = {
  id: string;
  name: string;
  owner: boolean;
  original: boolean;
  projects: Project[];
};
type User = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  tenants: Tenant[];
};
export type Session = { user: User | null; clientId?: string; sms: boolean };
type Toast = {
  message: string;
  severity: "success" | "info" | "warning" | "error";
};
type AppStateValue = {
  tenantId: string;
  projectId: string;
  persona: Persona;
  activeTenantName: string;
  activeProjectName: string;
  tenants: Tenant[];
  projects: Project[];
  tenant: Tenant;
  user: User;
  session: Session;
  allowed: (path: string) => boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
  setTenantId: (id: string) => void;
  setProjectId: (id: string) => void;
  profitLoss: ProfitLossResult | null;
  setProfitLoss: (value: ProfitLossResult | null) => void;
  notify: (message: string, severity?: Toast["severity"]) => void;
  isOperationBusy: (key: string) => boolean;
  runOperation: <T>(key: string, operation: () => Promise<T>) => Promise<T>;
};
const AppStateContext = createContext<AppStateValue | null>(null);
const SessionContext = createContext<Session | null>(null);
export function useSession() {
  return useContext(SessionContext)!;
}

function access(role: Role | undefined, path: string) {
  if (path === "/settings") return true;
  if (path === "/admin/users") return !role || role === "OWNER";
  if (!role) return false;
  if (path === "/approvals") return true;
  if (role === "APPROVER") return false;
  if (["/entries/new", "/stock"].includes(path)) return true;
  return (
    role !== "SITE_MANAGER" &&
    [
      "/customers/payments",
      "/vendors/payments",
      "/ledger",
      "/reports",
      "/dashboard",
      "/categories",
      "/vendors",
    ].includes(path)
  );
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [state, setState] = useState<{
    session: Session;
    tenant?: Tenant;
    project?: Project;
  }>();
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++seq.current;
    try {
      const session = await requestJson<Session>("/auth/session", "GET");
      if (id !== seq.current) return;
      const saved = selectedWorkspace();
      const tenants = session.user?.tenants;
      const tenant =
        tenants?.find((t) => t.id === saved.tenantId) ?? tenants?.[0];
      const project =
        tenant?.projects.find((p) => p.id === saved.projectId) ??
        tenant?.projects[0];
      selectWorkspace(tenant?.id ?? "", project?.id ?? "");
      setState({ session, tenant, project });
      setFailed(false);
    } catch {
      if (id === seq.current) setFailed(true);
    }
  }, []);
  useEffect(() => {
    void refresh();
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);
  const { session, tenant, project } = state ?? {};
  const role = project?.role;
  const valid = tenant && (role || tenant.owner) && access(role, path);
  const home = !tenant
    ? "/login"
    : !role
      ? "/admin/users"
      : role === "APPROVER"
        ? "/approvals"
        : role === "SITE_MANAGER"
          ? "/entries/new"
          : "/dashboard";
  useEffect(() => {
    if (session && path !== "/login" && !valid) router.replace(home);
  }, [session, path, valid, home, router]);
  if (failed)
    return (
      <Alert severity="error" action={<Button onClick={refresh}>Retry</Button>}>
        Unable to verify your session. Check the API connection.
      </Alert>
    );
  if (!session) return <LinearProgress />;
  if (path === "/login")
    return (
      <SessionContext.Provider value={session}>
        {children}
      </SessionContext.Provider>
    );
  if (!valid || !session.user) return <LinearProgress />;
  return (
    <Workspace
      key={[session.user.id, tenant.id, project?.id, role].join(":")}
      session={session}
      user={session.user}
      tenant={tenant}
      project={project}
      refresh={refresh}
    >
      {children}
    </Workspace>
  );
}

function Workspace({
  children,
  user,
  session,
  tenant,
  project,
  refresh,
}: {
  children: ReactNode;
  user: User;
  session: Session;
  tenant: Tenant;
  project?: Project;
  refresh: () => Promise<void>;
}) {
  const [profitLoss, setProfitLoss] = useState<ProfitLossResult | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const notify = useCallback(
    (message: string, severity: Toast["severity"] = "info") =>
      setToast({ message, severity }),
    [],
  );
  const busy = useRef(new Set<string>());
  const [busyKeys, setBusyKeys] = useState<string[]>([]);
  function switchTo(t: string, p: string) {
    if (busy.current.size) {
      notify("Wait for the current action to finish.");
      return;
    }
    selectWorkspace(t, p);
    location.reload();
  }
  const value: AppStateValue = {
    tenantId: tenant.id,
    projectId: project?.id ?? "",
    persona: labels[project?.role ?? "OWNER"],
    tenant,
    user,
    session,
    tenants: user.tenants,
    projects: tenant.projects,
    activeTenantName: tenant.name,
    activeProjectName: project?.name ?? "No projects",
    setTenantId: (t) => switchTo(t, ""),
    setProjectId: (p) => switchTo(tenant.id, p),
    allowed: (path) => access(project?.role, path),
    refresh,
    signOut: async () => {
      try {
        await requestJson("/auth/logout", "POST");
        sessionStorage.removeItem("cf-scope");
        location.replace("/login");
      } catch {
        notify("Sign out failed. Try again.", "error");
      }
    },
    profitLoss,
    setProfitLoss,
    notify,
    isOperationBusy: (key) => busyKeys.includes(key),
    runOperation: async (key, operation) => {
      if (busy.current.has(key)) throw Error("Already in progress");
      busy.current.add(key);
      setBusyKeys([...busy.current]);
      try {
        return await operation();
      } finally {
        busy.current.delete(key);
        setBusyKeys([...busy.current]);
      }
    },
  };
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
