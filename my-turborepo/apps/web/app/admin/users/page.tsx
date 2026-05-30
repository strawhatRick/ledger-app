"use client";

import { Add, Close, Download, Send, ViewColumn } from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Drawer,
  IconButton,
  MenuItem,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { AppShell } from "../../components/AppShell";
import { projects, users } from "../../lib/mockData";
import { useAppState } from "../../state/AppState";

export default function UsersPage() {
  const { notify } = useAppState();
  const [tab, setTab] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);

  function invite() {
    notify("Invitation queued in UI session. Real email delivery comes with auth/backend phase.", "success");
    setDrawerOpen(false);
  }

  return (
    <AppShell>
      <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ mt: 2, mb: 4, justifyContent: "space-between" }}>
        <Box>
          <Typography variant="h1" sx={{ fontSize: { xs: 40, md: 56 } }}>Users & Roles</Typography>
          <Typography color="text.secondary">Manage team access, organizational roles, and vendor permissions.</Typography>
        </Box>
        <Button variant="contained" startIcon={<Add />} onClick={() => setDrawerOpen(true)}>Add User</Button>
      </Stack>

      <Tabs value={tab} onChange={(_, value) => setTab(value)} sx={{ mb: 3, borderBottom: 1, borderColor: "divider" }}>
        <Tab label="Users" />
        <Tab label="Roles" />
        <Tab label="Vendors" />
        <Tab label="Categories" />
      </Tabs>

      <Card>
        <CardContent sx={{ p: 0 }}>
          <Stack direction="row" sx={{ p: 2, borderBottom: 1, borderColor: "divider", justifyContent: "space-between" }}>
            <TextField placeholder={`Filter ${tab === 0 ? "users" : "records"}...`} sx={{ width: 320 }} />
            <Stack direction="row" spacing={1}>
              <IconButton><ViewColumn /></IconButton>
              <IconButton><Download /></IconButton>
            </Stack>
          </Stack>
          <Box sx={{ overflowX: "auto" }}>
            <Table sx={{ minWidth: 850 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Email</TableCell>
                  <TableCell>Tenant Access</TableCell>
                  <TableCell>Assigned Persona</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {users.map((user) => (
                  <TableRow hover key={user.email}>
                    <TableCell>{user.name}</TableCell>
                    <TableCell sx={{ fontFamily: "var(--font-geist-mono)" }}>{user.email}</TableCell>
                    <TableCell>{user.access}</TableCell>
                    <TableCell>
                      <Chip label={user.persona} size="small" sx={{ bgcolor: "background.default" }} />
                    </TableCell>
                    <TableCell align="right">•••</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
          <Stack direction="row" spacing={3} sx={{ p: 2, justifyContent: "flex-end" }}>
            <Typography>Rows per page: 10</Typography>
            <Typography>1-4 of 42</Typography>
          </Stack>
        </CardContent>
      </Card>

      <Drawer anchor="right" open={drawerOpen} onClose={() => setDrawerOpen(false)} slotProps={{ paper: { sx: { width: { xs: "100%", md: 520 } } } }}>
        <Stack sx={{ height: "100%" }}>
          <Stack direction="row" sx={{ p: 3, borderBottom: 1, borderColor: "divider", justifyContent: "space-between" }}>
            <Box>
              <Typography variant="h3">Invite New User</Typography>
              <Typography variant="caption" sx={{ fontWeight: 800 }}>Configure persona and access levels.</Typography>
            </Box>
            <IconButton onClick={() => setDrawerOpen(false)}><Close /></IconButton>
          </Stack>
          <Stack spacing={3} sx={{ p: 3, flex: 1 }}>
            <Card>
              <CardContent>
                <Typography color="primary" sx={{ mb: 2, fontWeight: 800 }}>User Details</Typography>
                <Stack spacing={2}>
                  <TextField label="Full Name" placeholder="e.g. Jane Doe" fullWidth />
                  <TextField label="Email Address" placeholder="jane.doe@constructfin.com" fullWidth />
                </Stack>
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <Typography color="primary" sx={{ mb: 2, fontWeight: 800 }}>Access Control</Typography>
                <Stack spacing={2}>
                  <TextField label="Persona / Role" select defaultValue="" fullWidth>
                    <MenuItem value="">Select a role...</MenuItem>
                    <MenuItem value="owner">Owner</MenuItem>
                    <MenuItem value="accountant">Accountant</MenuItem>
                    <MenuItem value="site">Site Manager</MenuItem>
                    <MenuItem value="approver">Approver</MenuItem>
                  </TextField>
                  <TextField label="Project Access" select defaultValue={projects[0]?.id ?? ""} fullWidth>
                    {projects.map((project) => (
                      <MenuItem key={project.id} value={project.id}>{project.name}</MenuItem>
                    ))}
                  </TextField>
                </Stack>
              </CardContent>
            </Card>
            <Alert severity="info">
              An invitation email will be sent in the backend phase. For now the user remains a UI-level pending invitation.
            </Alert>
          </Stack>
          <Stack direction="row" spacing={2} sx={{ p: 3, borderTop: 1, borderColor: "divider", justifyContent: "flex-end" }}>
            <Button variant="outlined" onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button variant="contained" startIcon={<Send />} onClick={invite}>Invite User</Button>
          </Stack>
        </Stack>
      </Drawer>
    </AppShell>
  );
}
