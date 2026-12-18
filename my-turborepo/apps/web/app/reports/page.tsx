"use client";

import {
  Download,
  FilterList,
  Monitor,
  Payments,
  ReceiptLong,
} from "@mui/icons-material";
import {
  Box,
  Button,
  Card,
  CardContent,
  Grid,
  IconButton,
  LinearProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { AppShell } from "../components/AppShell";
import { MetricCard } from "../components/MetricCard";
import { StatusChip } from "../components/StatusChip";
import { downloadExport, getProfitLoss } from "../lib/api";
import { useAppState } from "../state/AppState";
import { useEffect, useState } from "react";
import Link from "next/link";
import { saveBlobAsDownload } from "../lib/download";

const breakdown: Array<[string, string, string, string, string, string]> = [
  ["01-000", "General Conditions", "$150,000", "$142,500", "+$7,500", "Under"],
  ["03-000", "Concrete", "$450,000", "$485,200", "-$35,200", "Over"],
  ["05-000", "Metals", "$820,000", "$815,000", "+$5,000", "Under"],
  ["09-000", "Finishes", "$320,000", "$290,000", "+$30,000", "Pending"],
  ["15-000", "Mechanical", "$600,000", "$610,500", "-$10,500", "Review"],
  ["16-000", "Electrical", "$500,500", "$497,300", "+$3,200", "Under"],
];

const vendorSpend: Array<[string, string, number]> = [
  ["Apex Steel Corp", "$815K", 85],
  ["Solid Foundation LLC", "$485K", 60],
  ["Volt Electric Inc.", "$350K", 45],
  ["Clear HVAC Solutions", "$280K", 35],
];

export default function ReportsPage() {
  const {
    activeProjectName,
    projectId,
    tenantId,
    profitLoss,
    setProfitLoss,
    notify,
    isOperationBusy,
    runOperation,
  } = useAppState();
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getProfitLoss(projectId)
      .then((result) => {
        if (active) setProfitLoss(result);
      })
      .catch((error) => {
        if (active)
          notify(
            error instanceof Error ? error.message : "Failed to load P&L",
            "error",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [notify, projectId, setProfitLoss]);

  async function refresh() {
    try {
      setProfitLoss(
        await runOperation("pnl-refresh", () => getProfitLoss(projectId)),
      );
      notify("P&L refreshed from backend", "success");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Failed to refresh P&L",
        "error",
      );
    }
  }

  async function exportFile(
    path: string,
    filename: string,
    operationKey: string,
  ) {
    try {
      const blob = await runOperation(operationKey, () =>
        downloadExport(`${path}?tenantId=${encodeURIComponent(tenantId)}`, {
          tenantId,
          idempotencyKey: crypto.randomUUID(),
        }),
      );
      saveBlobAsDownload(blob, filename);
      notify(`${filename} downloaded`, "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Export failed", "error");
    }
  }

  return (
    <AppShell>
      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={2}
        sx={{ mt: 2, mb: 4, justifyContent: "space-between" }}
      >
        <Box>
          <Typography variant="h1" sx={{ fontSize: { xs: 36, md: 42 } }}>
            Project P&L Dashboard
          </Typography>
          <Typography color="text.secondary">
            Real-time financial summary for {activeProjectName}.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button
            variant="outlined"
            onClick={refresh}
            disabled={isOperationBusy("pnl-refresh")}
          >
            {isOperationBusy("pnl-refresh") ? "Refreshing..." : "Refresh P&L"}
          </Button>
          <Button
            variant="contained"
            startIcon={<Download />}
            disabled={isOperationBusy("close-out-export")}
            onClick={() =>
              exportFile(
                `/projects/${projectId}/close-out.xlsx`,
                `constructfin-${projectId}-close-out.xlsx`,
                "close-out-export",
              )
            }
          >
            {isOperationBusy("close-out-export")
              ? "Exporting..."
              : "Export Close-out Report"}
          </Button>
          <Button
            variant="outlined"
            disabled={isOperationBusy("tally-export")}
            onClick={() =>
              exportFile(
                `/projects/${projectId}/tally.xml`,
                `constructfin-${projectId}-tally.xml`,
                "tally-export",
              )
            }
          >
            {isOperationBusy("tally-export")
              ? "Exporting..."
              : "Export to Tally"}
          </Button>
        </Stack>
      </Stack>

      {loading ? <LinearProgress sx={{ mb: 2 }} /> : null}

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid size={{ xs: 12, md: 4 }}>
          <MetricCard
            label="Total income"
            value={
              profitLoss
                ? "INR " + profitLoss.income.toLocaleString("en-IN")
                : "Unavailable"
            }
            helper="Posted entries"
            icon={<Payments color="primary" />}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <MetricCard
            label="Total costs"
            value={
              profitLoss
                ? "INR " + profitLoss.expense.toLocaleString("en-IN")
                : "Unavailable"
            }
            helper="Posted entries"
            icon={<ReceiptLong color="secondary" />}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 4 }}>
          <MetricCard
            label="Net profit"
            value={
              profitLoss
                ? "INR " + profitLoss.profit.toLocaleString("en-IN")
                : "Unavailable"
            }
            helper="Posted entries"
            icon={<Monitor />}
            inverse
          />
        </Grid>
      </Grid>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, xl: 8 }}>
          <Card>
            <CardContent sx={{ p: 0 }}>
              <Stack
                direction="row"
                sx={{
                  p: 3,
                  borderBottom: 1,
                  borderColor: "divider",
                  justifyContent: "space-between",
                }}
              >
                <Typography variant="h2">Cost Breakdown (sample)</Typography>
                <IconButton>
                  <FilterList />
                </IconButton>
              </Stack>
              <Box sx={{ overflowX: "auto" }}>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Cost Code</TableCell>
                      <TableCell>Description</TableCell>
                      <TableCell align="right">Budget</TableCell>
                      <TableCell align="right">Actuals</TableCell>
                      <TableCell align="right">Variance</TableCell>
                      <TableCell align="center">Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {breakdown.map(
                      ([
                        code,
                        description,
                        budget,
                        actuals,
                        variance,
                        status,
                      ]) => (
                        <TableRow hover key={code}>
                          <TableCell
                            sx={{ fontFamily: "var(--font-geist-mono)" }}
                          >
                            {code}
                          </TableCell>
                          <TableCell>{description}</TableCell>
                          <TableCell
                            align="right"
                            sx={{ fontFamily: "var(--font-geist-mono)" }}
                          >
                            {budget}
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{ fontFamily: "var(--font-geist-mono)" }}
                          >
                            {actuals}
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{
                              fontFamily: "var(--font-geist-mono)",
                              color: variance.startsWith("-")
                                ? "error.main"
                                : "#15803d",
                            }}
                          >
                            {variance}
                          </TableCell>
                          <TableCell align="center">
                            <StatusChip label={status} />
                          </TableCell>
                        </TableRow>
                      ),
                    )}
                  </TableBody>
                </Table>
              </Box>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, xl: 4 }}>
          <Card sx={{ height: "100%" }}>
            <CardContent>
              <Typography variant="h2" sx={{ mb: 4 }}>
                Vendor Spend (sample)
              </Typography>
              <Stack spacing={3}>
                {vendorSpend.map(([vendor, spend, value]) => (
                  <Box key={vendor}>
                    <Stack
                      direction="row"
                      sx={{ justifyContent: "space-between" }}
                    >
                      <Typography>{vendor}</Typography>
                      <Typography sx={{ fontFamily: "var(--font-geist-mono)" }}>
                        {spend}
                      </Typography>
                    </Stack>
                    <LinearProgress
                      variant="determinate"
                      value={Number(value)}
                      sx={{ mt: 1, height: 10, borderRadius: 5 }}
                    />
                  </Box>
                ))}
              </Stack>
              <Button component={Link} href="/vendors" fullWidth sx={{ mt: 6 }}>
                View Full Vendor Ledger
              </Button>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </AppShell>
  );
}
