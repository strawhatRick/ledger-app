"use client";

import { Download, TrendingDown, TrendingUp } from "@mui/icons-material";
import {
  Box,
  Button,
  Card,
  CardContent,
  Grid,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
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
import type { StagingEntry } from "../lib/types";
import { useAppState } from "../state/AppState";
import { requestJson, downloadExport, getProfitLoss } from "../lib/api";
import { useState, useEffect } from "react";
import { saveBlobAsDownload } from "../lib/download";

export default function LedgerPage() {
  const {
    persona,
    activeProjectName,
    projectId,
    tenantId,
    profitLoss,
    setProfitLoss,
    notify,
    isOperationBusy,
    runOperation,
  } = useAppState();
  const [entries, setEntries] = useState<
    (StagingEntry & { reversed: boolean; reversalOf: string | null })[]
  >([]);
  const [reverse, setReverse] = useState("");
  const [reason, setReason] = useState("");
  const [revision, reload] = useState(0);
  async function submit() {
    try {
      const result = await runOperation("reverse", () =>
        requestJson<{ required?: string }>(
          "/ledger/" + reverse + "/reverse",
          "POST",
          { reason },
        ),
      );
      notify(
        result.required ? "Reversal pending Owner approval" : "Reversal posted",
        "success",
      );
      setReverse("");
      reload((n) => n + 1);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Reversal failed", "error");
    }
  }
  useEffect(() => {
    requestJson<typeof entries>("/ledger", "GET")
      .then(setEntries)
      .catch(() => notify("Unable to load ledger", "error"));
    getProfitLoss(projectId)
      .then(setProfitLoss)
      .catch((error) =>
        notify(
          error instanceof Error
            ? error.message
            : "Failed to load ledger totals",
          "error",
        ),
      );
  }, [revision, notify, projectId, setProfitLoss]);
  const liveRows = entries
    .filter((entry) => entry.status === "APPROVED")
    .map((entry) => ({
      id: entry.id,
      date: entry.entryDate.slice(0, 10),
      project: activeProjectName,
      reversed: entry.reversed,
      reversalOf: entry.reversalOf,
      vendor: entry.vendorName,
      category: entry.ledgerCategoryId,
      entryType: entry.entryType,
      costType: entry.costType,
      amount: entry.entryType === "EXPENSE" ? -entry.amount : entry.amount,
      status: "APPROVED" as const,
    }));
  const rows = liveRows;

  async function exportLedger() {
    try {
      const blob = await runOperation("ledger-export", () =>
        downloadExport(
          `/projects/${projectId}/close-out.xlsx?tenantId=${encodeURIComponent(tenantId)}`,
          {
            tenantId,
            idempotencyKey: crypto.randomUUID(),
          },
        ),
      );
      saveBlobAsDownload(blob, `constructfin-${projectId}-ledger.xlsx`);
      notify("Ledger export downloaded", "success");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Ledger export failed",
        "error",
      );
    }
  }

  return (
    <AppShell>
      <Box sx={{ mt: 2, mb: 4 }}>
        <Typography variant="h1" sx={{ fontSize: { xs: 36, md: 42 } }}>
          Official Ledger
        </Typography>
        <Typography color="text.secondary">
          Manual ledger entries and reversals. Totals include accounting
          postings.
        </Typography>
      </Box>
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 6 }}>
          <MetricCard
            label="Total Approved Expenses"
            value={
              profitLoss
                ? `INR ${profitLoss.expense.toLocaleString()}`
                : "Loading"
            }
            helper="Live accounting totals"
            icon={<TrendingDown color="error" />}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <MetricCard
            label="Total Approved Income"
            value={
              profitLoss
                ? `INR ${profitLoss.income.toLocaleString()}`
                : "Loading"
            }
            helper="Live accounting totals"
            icon={<TrendingUp color="primary" />}
          />
        </Grid>
      </Grid>
      <Card sx={{ mt: 3 }}>
        <CardContent sx={{ p: 0 }}>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={2}
            sx={{
              p: 2,
              bgcolor: "background.default",
              borderBottom: 1,
              borderColor: "divider",
              justifyContent: "space-between",
            }}
          >
            <Typography>{activeProjectName}</Typography>
            <Button
              variant="outlined"
              startIcon={<Download />}
              disabled={isOperationBusy("ledger-export")}
              onClick={exportLedger}
            >
              {isOperationBusy("ledger-export")
                ? "Exporting..."
                : "Export to Excel"}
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
                  <TableCell>Correction</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map((row) => (
                  <TableRow hover key={row.id}>
                    <TableCell sx={{ fontFamily: "var(--font-geist-mono)" }}>
                      {row.date}
                    </TableCell>
                    <TableCell>{row.project}</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>{row.vendor}</TableCell>
                    <TableCell>{row.category}</TableCell>
                    <TableCell>
                      <StatusChip
                        label={
                          row.entryType === "INCOME" ? "Income" : "Expense"
                        }
                      />
                    </TableCell>
                    <TableCell>{row.costType}</TableCell>
                    <TableCell
                      align="right"
                      sx={{
                        fontFamily: "var(--font-geist-mono)",
                        fontWeight: 800,
                      }}
                    >
                      {row.amount < 0 ? "-" : ""}INR{" "}
                      {Math.abs(row.amount).toLocaleString()}
                    </TableCell>
                    <TableCell align="center">
                      <StatusChip label={row.status} />
                    </TableCell>
                    <TableCell>
                      {row.reversed ? (
                        "Reversed"
                      ) : row.reversalOf ? (
                        "Reversal"
                      ) : (
                        <Button
                          onClick={() => {
                            setReverse(row.id);
                            setReason("");
                          }}
                        >
                          Reverse
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
          <Stack
            direction="row"
            sx={{
              p: 2,
              borderTop: 1,
              borderColor: "divider",
              justifyContent: "space-between",
            }}
          >
            <Typography>{rows.length} entries</Typography>
          </Stack>
        </CardContent>
      </Card>
      <Dialog open={!!reverse} onClose={() => setReverse("")}>
        <DialogTitle>Reverse entry?</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 2 }}>
            {persona === "Owner"
              ? "This will post an offset immediately."
              : "This will require Owner approval."}{" "}
            The original entry stays in the ledger.
          </Typography>
          <TextField
            label="Reason"
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            fullWidth
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReverse("")}>Cancel</Button>
          <Button
            color="error"
            disabled={!reason.trim() || isOperationBusy("reverse")}
            onClick={submit}
          >
            {persona === "Owner" ? "Post reversal" : "Request reversal"}
          </Button>
        </DialogActions>
      </Dialog>
    </AppShell>
  );
}
