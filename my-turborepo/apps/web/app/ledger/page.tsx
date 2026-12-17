"use client";

import { Download, FilterList, MoreVert, TrendingDown, TrendingUp } from "@mui/icons-material";
import {
  Box,
  Button,
  Card,
  CardContent,
  Grid,
  IconButton,
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { AppShell } from "../components/AppShell";
import { MetricCard } from "../components/MetricCard";
import { StatusChip } from "../components/StatusChip";
import { ledgerRows } from "../lib/mockData";
import { useAppState } from "../state/AppState";
import { downloadExport, getProfitLoss } from "../lib/api";
import { useEffect } from "react";

export default function LedgerPage() {
  const { entries, projectId, tenantId, profitLoss, setProfitLoss, notify, isOperationBusy, runOperation } = useAppState();
  useEffect(() => {
    getProfitLoss(projectId)
      .then(setProfitLoss)
      .catch((error) => notify(error instanceof Error ? error.message : "Failed to load ledger totals", "error"));
  }, [notify, projectId, setProfitLoss]);
  const liveRows = entries
    .filter((entry) => entry.status === "APPROVED")
    .map((entry) => ({
      id: entry.id,
      date: entry.entryDate.slice(0, 10),
      project: entry.projectId,
      vendor: entry.vendorName,
      category: entry.ledgerCategoryId,
      entryType: entry.entryType,
      costType: entry.costType,
      amount: entry.entryType === "EXPENSE" ? -entry.amount : entry.amount,
      status: "APPROVED" as const,
    }));
  const rows = [...liveRows, ...ledgerRows];

  async function exportLedger() {
    try {
      const blob = await runOperation("ledger-export", () =>
        downloadExport(`/projects/${projectId}/close-out.xlsx?tenantId=${encodeURIComponent(tenantId)}`, {
          tenantId,
          idempotencyKey: crypto.randomUUID(),
        }),
      );
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `constructfin-${projectId}-ledger.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
      notify("Ledger export downloaded", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Ledger export failed", "error");
    }
  }

  return (
    <AppShell>
      <Box sx={{ mt: 2, mb: 4 }}>
        <Typography variant="h1" sx={{ fontSize: { xs: 36, md: 42 } }}>Official Ledger</Typography>
        <Typography color="text.secondary">Master view of all approved financial entries.</Typography>
      </Box>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 6 }}>
          <MetricCard label="Total Approved Expenses" value={profitLoss ? `$${profitLoss.expense.toLocaleString()}` : "$1,452,890.00"} helper="Live accounting totals" icon={<TrendingDown color="error" />} />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <MetricCard label="Total Approved Income" value={profitLoss ? `$${profitLoss.income.toLocaleString()}` : "$2,100,000.00"} helper="Live accounting totals" icon={<TrendingUp color="primary" />} />
        </Grid>
      </Grid>
      <Card sx={{ mt: 3 }}>
        <CardContent sx={{ p: 0 }}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ p: 2, bgcolor: "background.default", borderBottom: 1, borderColor: "divider", justifyContent: "space-between" }}>
            <Stack direction="row" spacing={1}>
              <TextField label="Filter Project" select value="Project Alpha" sx={{ minWidth: 220 }}>
                <MenuItem value="Project Alpha">Project Alpha</MenuItem>
              </TextField>
              <IconButton><FilterList /></IconButton>
            </Stack>
            <Button variant="outlined" startIcon={<Download />} disabled={isOperationBusy("ledger-export")} onClick={exportLedger}>
              {isOperationBusy("ledger-export") ? "Exporting..." : "Export to Excel"}
            </Button>
          </Stack>
          <Box sx={{ overflowX: "auto" }}>
            <Table sx={{ minWidth: 900 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Date</TableCell>
                  <TableCell>Project</TableCell>
                  <TableCell>Vendor</TableCell>
                  <TableCell>Category</TableCell>
                  <TableCell>Entry Type</TableCell>
                  <TableCell>Cost Type</TableCell>
                  <TableCell align="right">Amount</TableCell>
                  <TableCell align="center">Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row) => (
                  <TableRow hover key={row.id}>
                    <TableCell sx={{ fontFamily: "var(--font-geist-mono)" }}>{row.date}</TableCell>
                    <TableCell>{row.project}</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>{row.vendor}</TableCell>
                    <TableCell>{row.category}</TableCell>
                    <TableCell><StatusChip label={row.entryType === "INCOME" ? "Income" : "Expense"} /></TableCell>
                    <TableCell>{row.costType}</TableCell>
                    <TableCell align="right" sx={{ fontFamily: "var(--font-geist-mono)", fontWeight: 800 }}>
                      {row.amount < 0 ? "-" : ""}${Math.abs(row.amount).toLocaleString()}
                    </TableCell>
                    <TableCell align="center"><StatusChip label={row.status} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
          <Stack direction="row" sx={{ p: 2, borderTop: 1, borderColor: "divider", justifyContent: "space-between" }}>
            <Typography>Showing 1-{rows.length} of {rows.length + 138} entries</Typography>
            <IconButton><MoreVert /></IconButton>
          </Stack>
        </CardContent>
      </Card>
    </AppShell>
  );
}
