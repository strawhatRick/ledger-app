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

export default function DashboardPage() {
  return (
    <AppShell>
      <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ mt: 2, mb: 4, justifyContent: "space-between" }}>
        <Box>
          <Typography variant="h1" sx={{ fontSize: { xs: 36, md: 42 } }}>
            Project Dashboard
          </Typography>
          <Typography color="text.secondary">
            Financial overview for PRJ-772: Hudson River Expansion
          </Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" startIcon={<Download />}>
            Export
          </Button>
          <Button variant="contained" startIcon={<RequestQuote />}>
            New Invoice
          </Button>
        </Stack>
      </Stack>

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 3 }}>
          <MetricCard label="Total Budget" value="$12.5M" helper="Fully Approved" icon={<AccountBalanceWallet color="primary" />} />
        </Grid>
        <Grid size={{ xs: 12, md: 3 }}>
          <MetricCard label="Invoiced to Date" value="$4.2M" helper="33.6% of Budget" icon={<ReceiptLong color="primary" />} />
        </Grid>
        <Grid size={{ xs: 12, md: 3 }}>
          <MetricCard label="Remaining Balance" value="$8.3M" helper="Excludes pending drafts" icon={<Savings color="primary" />} />
        </Grid>
        <Grid size={{ xs: 12, md: 3 }}>
          <Card sx={{ height: "100%" }}>
            <CardContent>
              <Stack direction="row" sx={{ justifyContent: "space-between" }}>
                <Typography sx={{ fontWeight: 800 }}>Project Health</Typography>
                <Typography sx={{ bgcolor: "#e6f4ea", color: "#137333", px: 1, borderRadius: 1, fontWeight: 900 }}>
                  ON TRACK
                </Typography>
              </Stack>
              <Box sx={{ mt: 4 }}>
                <Stack direction="row" sx={{ justifyContent: "space-between" }}>
                  <Typography>Time Elapsed</Typography>
                  <Typography>45%</Typography>
                </Stack>
                <LinearProgress variant="determinate" value={45} sx={{ mt: 1, height: 8, borderRadius: 4 }} />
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
              <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
                <Typography variant="h2">Budget vs. Actuals</Typography>
                <IconButton><MoreHoriz /></IconButton>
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
                      bgcolor: index % 2 ? "primary.main" : steelStone.surfaceContainerHighest,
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
              <Stack direction="row" sx={{ p: 3, borderBottom: 1, borderColor: "divider", justifyContent: "space-between" }}>
                <Typography variant="h2">Recent Activity</Typography>
                <Button size="small">View All</Button>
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
