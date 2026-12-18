"use client";
import {
  Alert,
  Box,
  Button,
  Card,
  Checkbox,
  Chip,
  Drawer,
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableRow,
  TableCell,
  TableHead,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { labels, useAppState, type Role } from "../../state/AppState";
import { requestJson } from "../../lib/api";

type Assignment = Exclude<Role, "OWNER">;
type Member = {
  id: string;
  active: boolean;
  persona: string;
  user: { name: string; email: string | null; phone: string | null };
  grants: { projectId: string; role: Assignment }[];
};
type Invite = {
  id: string;
  name: string;
  contact: string;
  persona: string;
  expiresAt: string;
};
type Team = { members: Member[]; pending: Invite[] };
export default function TeamPage() {
  const { projects, tenant, notify, refresh, runOperation, isOperationBusy } =
    useAppState();
  const [team, setTeam] = useState<Team>({ members: [], pending: [] });
  const [tab, setTab] = useState(0);
  const [panel, setPanel] = useState<"invite" | "edit" | "project" | null>(
    null,
  );
  const [member, setMember] = useState<Member>();
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [active, setActive] = useState(true);
  const [owner, setOwner] = useState(false);
  const [link, setLink] = useState("");
  const [roles, setRoles] = useState<Record<string, Assignment | "">>({});
  const [revision, reload] = useState(0);
  const grants = Object.entries(roles)
    .filter(([, role]) => role)
    .map(([projectId, role]) => ({ projectId, role }));
  useEffect(() => {
    let current = true;
    requestJson<Team>("/admin/users", "GET")
      .then((result) => {
        if (current) setTeam(result);
      })
      .catch(() => notify("Could not load members", "error"));
    return () => {
      current = false;
    };
  }, [revision, notify]);
  function open(mode: typeof panel, m?: Member) {
    setName(m?.user.name ?? "");
    setContact("");
    setActive(m?.active ?? true);
    setRoles(
      Object.fromEntries(m?.grants.map((g) => [g.projectId, g.role]) ?? []),
    );
    setOwner(false);
    setMember(m);
    setPanel(mode);
    setLink("");
  }
  async function save(revoke?: string) {
    const path = revoke
      ? "invitations/" + revoke + "/revoke"
      : panel === "project"
        ? "projects"
        : member
          ? "members/" + member.id
          : "invite";
    try {
      const result = await runOperation("access", () =>
        requestJson<{ link?: string }>(
          "/admin/" + path,
          "POST",
          revoke ? {} : { name, contact, owner, code: contact, active, grants },
        ),
      );
      if (result.link) {
        setLink(result.link);
        setTab(1);
      } else {
        setPanel(null);
        notify("Access settings saved", "success");
      }
      reload((n) => n + 1);
      if (path === "projects") await refresh();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Unable to save", "error");
    }
  }
  const busy = isOperationBusy("access");
  return (
    <AppShell>
      <Stack spacing={3} sx={{ mt: 3 }}>
        <Stack
          direction={{ xs: "column", md: "row" }}
          spacing={1}
          sx={{ justifyContent: "space-between" }}
        >
          <Box>
            <Typography variant="h1">Users &amp; roles</Typography>
            <Typography>{tenant.name} · Company access</Typography>
          </Box>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <Button variant="outlined" onClick={() => open("project")}>
              New project
            </Button>
            <Button variant="contained" onClick={() => open("invite")}>
              Invite user
            </Button>
          </Stack>
        </Stack>
        {!projects.length && (
          <Alert severity="info">
            Create your first project to start recording transactions and
            assigning staff.
          </Alert>
        )}
        <Tabs value={tab} onChange={(_, n) => setTab(n)}>
          <Tab label="Members" />
          <Tab label={"Invitations (" + team.pending.length + ")"} />
        </Tabs>
        <Card sx={{ overflowX: "auto" }}>
          <Table>
            <TableHead>
              <TableRow>
                {["Name", "Login", "Access", "Status", "Actions"].map((h) => (
                  <TableCell key={h}>{h}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {tab === 0
                ? team.members.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell>{m.user.name}</TableCell>
                      <TableCell>{m.user.email || m.user.phone}</TableCell>
                      <TableCell>
                        {m.persona === "MEMBER"
                          ? m.grants.map((g) => (
                              <Box key={g.projectId}>
                                {
                                  projects.find((p) => p.id === g.projectId)
                                    ?.name
                                }
                                : {labels[g.role]}
                              </Box>
                            ))
                          : m.persona === "ORIGINAL_OWNER"
                            ? "Original Owner"
                            : "Owner"}
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          color={m.active ? "success" : "default"}
                          label={m.active ? "Active" : "Suspended"}
                        />
                      </TableCell>
                      <TableCell>
                        {m.persona === "MEMBER" ? (
                          <Button onClick={() => open("edit", m)}>
                            Edit access
                          </Button>
                        ) : (
                          "Protected"
                        )}
                      </TableCell>
                    </TableRow>
                  ))
                : team.pending.map((i) => (
                    <TableRow key={i.id}>
                      <TableCell>{i.name}</TableCell>
                      <TableCell>{i.contact}</TableCell>
                      <TableCell>{i.persona}</TableCell>
                      <TableCell>
                        Expires {new Date(i.expiresAt).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        {(tenant.original || i.persona === "MEMBER") && (
                          <Button
                            color="error"
                            disabled={busy}
                            onClick={() => save(i.id)}
                          >
                            Revoke
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
            </TableBody>
          </Table>
        </Card>
      </Stack>
      <Drawer
        anchor="right"
        open={!!panel}
        onClose={() => !busy && setPanel(null)}
      >
        <Stack spacing={3} sx={{ p: 3, width: "min(440px,100vw)" }}>
          <Typography variant="h2">
            {panel === "project"
              ? "Create project"
              : member
                ? "Edit access"
                : "Invite new user"}
          </Typography>
          {link ? (
            <>
              <Alert severity="success">
                Share this single-use link privately with {name}. It expires in
                48 hours and cannot be displayed again.
              </Alert>
              <TextField
                label="Private invitation"
                value={link}
                multiline
                slotProps={{ input: { readOnly: true } }}
              />
              <Button
                variant="contained"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link);
                    notify("Link copied", "success");
                  } catch {
                    notify("Select the link to copy it manually.");
                  }
                }}
              >
                Copy link
              </Button>
            </>
          ) : (
            <>
              <TextField
                label={panel === "project" ? "Project name" : "Full name"}
                value={name}
                disabled={!!member}
                onChange={(e) => setName(e.target.value)}
              />
              {!member && (
                <TextField
                  label={
                    panel === "project"
                      ? "Project code"
                      : "Google email or Indian mobile"
                  }
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                />
              )}
              {panel !== "project" && (
                <>
                  {member ? (
                    <FormControlLabel
                      label="Active access"
                      control={
                        <Switch
                          checked={active}
                          onChange={(e) => setActive(e.target.checked)}
                        />
                      }
                    />
                  ) : (
                    tenant.original && (
                      <FormControlLabel
                        control={
                          <Checkbox
                            checked={owner}
                            onChange={(e) => setOwner(e.target.checked)}
                          />
                        }
                        label="Appoint a protected Owner"
                      />
                    )
                  )}
                  {owner ? (
                    <Alert severity="warning">
                      Owners have permanent access to all projects and cannot be
                      suspended or demoted.
                    </Alert>
                  ) : (
                    <>
                      <Typography variant="h3">Project assignments</Typography>
                      {projects.map((p) => (
                        <TextField
                          key={p.id}
                          select
                          label={p.name}
                          value={roles[p.id] || ""}
                          onChange={(e) =>
                            setRoles({
                              ...roles,
                              [p.id]: e.target.value as Assignment,
                            })
                          }
                        >
                          <MenuItem value="">No access</MenuItem>
                          {(
                            ["ACCOUNTANT", "SITE_MANAGER", "APPROVER"] as const
                          ).map((role) => (
                            <MenuItem value={role} key={role}>
                              {labels[role]}
                            </MenuItem>
                          ))}
                        </TextField>
                      ))}
                    </>
                  )}
                </>
              )}
              <Button
                variant="contained"
                onClick={() => save()}
                disabled={
                  busy ||
                  !name.trim() ||
                  (!member && !contact.trim()) ||
                  (panel !== "project" && !owner && !grants.length)
                }
              >
                {member
                  ? "Save access"
                  : panel === "project"
                    ? "Create project"
                    : "Generate private link"}
              </Button>
            </>
          )}
          <Button disabled={busy} onClick={() => open(null)}>
            {link ? "Done" : "Cancel"}
          </Button>
        </Stack>
      </Drawer>
    </AppShell>
  );
}
