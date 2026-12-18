"use client";

import {
  AccountBalanceWallet,
  Download,
  MoreHoriz,
  ReceiptLong,
  RequestQuote,
  Savings,
} from "@mui/icons-material";
import {
  Box,
  Button,
  Card,
  CardContent,
  Grid,
  IconButton,
  LinearProgress,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Stack,
  Typography,
} from "@mui/material";
import { AppShell } from "../components/AppShell";
import { MetricCard } from "../components/MetricCard";
import { activity } from "../lib/mockData";
import { steelStone } from "../theme/steelStoneTheme";
import { downloadExport, getProfitLoss } from "../lib/api";
import { useAppState } from "../state/AppState";
import { useEffect } from "react";
import Link from "next/link";
import { saveBlobAsDownload } from "../lib/download";

export default function DashboardPage() {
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

  useEffect(() => {
    getProfitLoss(projectId)
      .then(setProfitLoss)
      .catch((error) =>
        notify(
          error instanceof Error
            ? error.message
            : "Failed to load dashboard totals",
          "error",
        ),
      );
  }, [notify, projectId, setProfitLoss]);

  async function exportDashboard() {
    try {
      const blob = await runOperation("dashboard-export", () =>
        downloadExport(
          `/projects/${projectId}/close-out.xlsx?tenantId=${encodeURIComponent(tenantId)}`,
          {
            tenantId,
            idempotencyKey: crypto.randomUUID(),
          },
        ),
      );
      saveBlobAsDownload(blob, `constructfin-${projectId}-close-out.xlsx`);
      notify("Close-out report downloaded", "success");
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
            Project Dashboard
          </Typography>
          <Typography color="text.secondary">
            Financial overview for {activeProjectName}
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button
            variant="outlined"
            startIcon={<Download />}
            disabled={isOperationBusy("dashboard-export")}
            onClick={exportDashboard}
          >
            {isOperationBusy("dashboard-export") ? "Exporting..." : "Export"}
          </Button>
          <Button
            component={Link}
            href="/entries/new"
            variant="contained"
            startIcon={<RequestQuote />}
          >
            New Entry
          </Button>
        </Stack>
      </Stack>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 3 }}>
          <MetricCard
            label="Total costs"
            value={
              profitLoss
                ? "INR " + profitLoss.expense.toLocaleString("en-IN")
                : "Unavailable"
            }
            helper="Posted entries"
            icon={<AccountBalanceWallet color="primary" />}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 3 }}>
          <MetricCard
            label="Total income"
            value={
              profitLoss
                ? "INR " + profitLoss.income.toLocaleString("en-IN")
                : "Unavailable"
            }
            helper="Posted entries"
            icon={<ReceiptLong color="primary" />}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 3 }}>
          <MetricCard
            label="Net profit"
            value={
              profitLoss
                ? "INR " + profitLoss.profit.toLocaleString("en-IN")
                : "Unavailable"
            }
            helper="Posted entries"
            icon={<Savings color="primary" />}
          />
        </Grid>
        <Grid size={{ xs: 12, md: 3 }}>
          <Card sx={{ height: "100%" }}>
            <CardContent>
              <Stack direction="row" sx={{ justifyContent: "space-between" }}>
                <Typography sx={{ fontWeight: 800 }}>
                  Health (sample)
                </Typography>
                <Typography
                  sx={{
                    bgcolor: "#e6f4ea",
                    color: "#137333",
                    px: 1,
                    borderRadius: 1,
                    fontWeight: 900,
                  }}
                >
                  ON TRACK
                </Typography>
              </Stack>
              <Box sx={{ mt: 4 }}>
                <Stack direction="row" sx={{ justifyContent: "space-between" }}>
                  <Typography>Time Elapsed</Typography>
                  <Typography>45%</Typography>
                </Stack>
                <LinearProgress
                  variant="determinate"
                  value={45}
                  sx={{ mt: 1, height: 8, borderRadius: 4 }}
                />
              </Box>
              <Box sx={{ mt: 3 }}>
                <Stack direction="row" sx={{ justifyContent: "space-between" }}>
                  <Typography>Budget Consumed</Typography>
                  <Typography>33.6%</Typography>
                </Stack>
                <LinearProgress
                  variant="determinate"
                  value={33.6}
                  color="secondary"
                  sx={{ mt: 1, height: 8, borderRadius: 4 }}
                />
              </Box>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Card>
            <CardContent>
              <Stack
                direction="row"
                sx={{ justifyContent: "space-between", alignItems: "center" }}
              >
                <Typography variant="h2">
                  Budget vs. Actuals (sample)
                </Typography>
                <IconButton>
                  <MoreHoriz />
                </IconButton>
              </Stack>
              <Box
                sx={{
                  mt: 3,
                  minHeight: 360,
                  border: 1,
                  borderStyle: "dashed",
                  borderColor: "divider",
                  borderRadius: 2,
                  bgcolor: steelStone.surfaceContainerLow,
                  display: "flex",
                  alignItems: "end",
                  justifyContent: "center",
                  gap: 3,
                  p: 4,
                }}
              >
                {[48, 32, 64, 40, 56, 48, 72, 24].map((height, index) => (
                  <Box
                    key={index}
                    sx={{
                      width: 48,
                      height: `${height}%`,
                      bgcolor:
                        index % 2
                          ? "primary.main"
                          : steelStone.surfaceContainerHighest,
                      borderRadius: "4px 4px 0 0",
                    }}
                  />
                ))}
              </Box>
            </CardContent>
          </Card>
        </Grid>
        <Grid size={{ xs: 12, lg: 4 }}>
          <Card sx={{ height: "100%" }}>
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
                <Typography variant="h2">Sample activity</Typography>
                <Button component={Link} href="/approvals" size="small">
                  View All
                </Button>
              </Stack>
              <List>
                {activity.map((item) => (
                  <ListItem key={item.title} divider alignItems="flex-start">
                    <ListItemIcon>
                      <ReceiptLong color="primary" />
                    </ListItemIcon>
                    <ListItemText
                      primary={item.title}
                      secondary={`${item.detail} · ${item.amount} · ${item.when}`}
                    />
                  </ListItem>
                ))}
              </List>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </AppShell>
  );
}
