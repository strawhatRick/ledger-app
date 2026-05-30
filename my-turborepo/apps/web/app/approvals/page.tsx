"use client";

import { CheckCircle, Close, FilterList, MoreVert, Warning } from "@mui/icons-material";
import {
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Drawer,
  IconButton,
  LinearProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { AppShell } from "../components/AppShell";
import { StatusChip } from "../components/StatusChip";
import { approveEntry, createPostingBatch } from "../lib/api";
import type { ApprovalRow } from "../lib/types";
import { useAppState } from "../state/AppState";

export default function ApprovalsPage() {
  const { approvals, projectId, postingBatchId, markApproved, setPostingBatchId, notify } = useAppState();
  const [selected, setSelected] = useState<ApprovalRow | null>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  async function onApprove() {
    if (!selected?.realEntryId) {
      notify("Mock approval reviewed. Create a new entry to approve against the live backend.", "info");
      setSelected(null);
      return;
    }

    setBusy(true);
    try {
      const batchId = postingBatchId || (await createPostingBatch(projectId, "UI Approval Batch")).id;
      setPostingBatchId(batchId);
      await approveEntry(selected.realEntryId, batchId);
      markApproved(selected.realEntryId, batchId);
      notify("Entry approved into the official ledger", "success");
      setSelected(null);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Failed to approve entry", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ mt: 2, mb: 4, justifyContent: "space-between" }}>
        <Box>
          <Typography variant="h1" sx={{ fontSize: { xs: 36, md: 42 } }}>Pending Approvals</Typography>
          <Typography color="text.secondary">Review and manage structural and material requisitions.</Typography>
        </Box>
        <Stack direction="row" spacing={2}>
          <TextField placeholder="Search entries..." />
          <Button variant="outlined" startIcon={<FilterList />}>Filter</Button>
        </Stack>
      </Stack>

      <Card>
        <CardContent sx={{ p: 0 }}>
          <Box sx={{ overflowX: "auto" }}>
            <Table sx={{ minWidth: 900 }}>
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox"><Checkbox /></TableCell>
                  <TableCell>Submitter</TableCell>
                  <TableCell>Project / Category</TableCell>
                  <TableCell>Vendor</TableCell>
                  <TableCell align="right">Amount</TableCell>
                  <TableCell align="center">Risk Marker</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {approvals.map((row) => (
                  <TableRow hover key={row.id} onClick={() => setSelected(row)} sx={{ cursor: "pointer" }}>
                    <TableCell padding="checkbox"><Checkbox /></TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
                        <Avatar sx={{ bgcolor: row.risk === "High Value" ? "primary.main" : "secondary.main" }}>
                          {row.submitter.replace(".", "").split(" ").map((part) => part[0]).join("")}
                        </Avatar>
                        <Box>
                          <Typography>{row.submitter}</Typography>
                          <Typography variant="body2" color="text.secondary">{row.role}</Typography>
                        </Box>
                      </Stack>
                    </TableCell>
                    <TableCell>
                      <Typography>{row.project}</Typography>
                      <Typography variant="body2" color="text.secondary">{row.category}</Typography>
                    </TableCell>
                    <TableCell>{row.vendor}</TableCell>
                    <TableCell align="right" sx={{ fontFamily: "var(--font-geist-mono)", fontWeight: 800 }}>
                      ${row.amount.toLocaleString()}
                    </TableCell>
                    <TableCell align="center">
                      <StatusChip label={row.risk === "High Value" ? "High Value" : "Standard"} />
                    </TableCell>
                    <TableCell align="right">
                      <IconButton onClick={(event) => event.stopPropagation()}><MoreVert /></IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
          <Stack direction="row" sx={{ p: 2, bgcolor: "background.default", borderTop: 1, borderColor: "divider", justifyContent: "space-between" }}>
            <Typography>Showing 1-{approvals.length} of {approvals.length + 39} entries</Typography>
            <Typography color="text.secondary">Rows per page: 10</Typography>
          </Stack>
        </CardContent>
      </Card>

      <Drawer anchor="right" open={Boolean(selected)} onClose={() => setSelected(null)} slotProps={{ paper: { sx: { width: { xs: "100%", md: 500 } } } }}>
        {selected ? (
          <Stack sx={{ height: "100%" }}>
            <Stack direction="row" sx={{ p: 3, borderBottom: 1, borderColor: "divider", justifyContent: "space-between" }}>
              <Box>
                <Typography variant="caption" sx={{ fontWeight: 800 }}>{selected.id} · Pending</Typography>
                <Typography variant="h3">{selected.category} Order</Typography>
              </Box>
              <IconButton onClick={() => setSelected(null)}><Close /></IconButton>
            </Stack>
            <Stack spacing={3} sx={{ p: 3, flex: 1, overflowY: "auto" }}>
              <Card>
                <CardContent>
                  <Stack direction="row" sx={{ justifyContent: "space-between" }}>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 800 }}>Requested Amount</Typography>
                      <Typography variant="h3" sx={{ fontFamily: "var(--font-geist-mono)" }}>
                        ${selected.amount.toLocaleString()}
                      </Typography>
                    </Box>
                    <StatusChip label={selected.risk} />
                  </Stack>
                </CardContent>
              </Card>
              <Box>
                <Typography variant="h3" sx={{ mb: 2 }}>Requisition Details</Typography>
                <GridLike rows={[
                  ["Project", selected.project],
                  ["Vendor", selected.vendor],
                  ["Submitted By", selected.submitter],
                  ["Role", selected.role],
                ]} />
              </Box>
              <Box>
                <Typography variant="h3" sx={{ mb: 2 }}>Budget Impact</Typography>
                <Card>
                  <CardContent>
                    <Stack direction="row" sx={{ justifyContent: "space-between" }}>
                      <Typography>Category Budget: Concrete</Typography>
                      <Typography sx={{ fontWeight: 800 }}>Remaining After: $110,500</Typography>
                    </Stack>
                    <LinearProgress variant="determinate" value={77} color={selected.risk === "High Value" ? "secondary" : "primary"} sx={{ mt: 2, height: 14, borderRadius: 1 }} />
                  </CardContent>
                </Card>
              </Box>
              <Box>
                <Typography variant="h3" sx={{ mb: 1 }}>Submitter Notes</Typography>
                <Typography color="text.secondary" sx={{ bgcolor: "background.paper", p: 2, border: 1, borderColor: "divider", borderRadius: 1 }}>
                  “{selected.notes}”
                </Typography>
              </Box>
              <TextField
                label="Reviewer Comments"
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                multiline
                minRows={4}
                fullWidth
              />
            </Stack>
            <Stack direction="row" spacing={2} sx={{ p: 3, borderTop: 1, borderColor: "divider", justifyContent: "flex-end" }}>
              <Button color="error" variant="outlined" startIcon={<Warning />} onClick={() => notify("Rejection is UI-only in this pass", "warning")}>
                Reject
              </Button>
              <Button variant="contained" startIcon={<CheckCircle />} disabled={busy} onClick={onApprove}>
                Approve
              </Button>
            </Stack>
          </Stack>
        ) : null}
      </Drawer>
    </AppShell>
  );
}

function GridLike({ rows }: { rows: Array<[string, string]> }) {
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
      {rows.map(([label, value]) => (
        <Box key={label}>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 800 }}>{label}</Typography>
          <Typography>{value}</Typography>
        </Box>
      ))}
    </Box>
  );
}
