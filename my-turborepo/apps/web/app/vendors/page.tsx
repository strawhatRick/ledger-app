"use client";

import { Add, FilterList, MoreVert, Sort } from "@mui/icons-material";
import {
  Box,
  Button,
  Card,
  CardContent,
  IconButton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { AppShell } from "../components/AppShell";
import { StatusChip } from "../components/StatusChip";
import { vendors } from "../lib/mockData";

export default function VendorsPage() {
  return (
    <AppShell>
      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={2}
        sx={{ mt: 2, mb: 4, justifyContent: "space-between" }}
      >
        <Box>
          <Typography variant="h1" sx={{ fontSize: { xs: 36, md: 42 } }}>
            Vendors Directory (sample)
          </Typography>
          <Typography color="text.secondary">
            Manage approved contractors and suppliers
          </Typography>
        </Box>
        <Button disabled variant="contained" startIcon={<Add />}>
          Register Vendor
        </Button>
      </Stack>
      <Card>
        <CardContent sx={{ p: 0 }}>
          <Stack
            direction="row"
            sx={{
              p: 2,
              bgcolor: "background.default",
              borderBottom: 1,
              borderColor: "divider",
              justifyContent: "space-between",
            }}
          >
            <Stack direction="row" spacing={1}>
              <Button variant="outlined" startIcon={<FilterList />}>
                Filter
              </Button>
              <Button variant="outlined" startIcon={<Sort />}>
                Sort
              </Button>
            </Stack>
            <Typography color="text.secondary">142 Total Vendors</Typography>
          </Stack>
          <Box sx={{ overflowX: "auto" }}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Vendor Name</TableCell>
                  <TableCell>Category</TableCell>
                  <TableCell align="center">Active Projects</TableCell>
                  <TableCell align="right">Total Spend (YTD)</TableCell>
                  <TableCell align="center">Status</TableCell>
                  <TableCell align="center">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {vendors.map((vendor) => (
                  <TableRow hover key={vendor.id}>
                    <TableCell>
                      <Typography color="primary" sx={{ fontWeight: 800 }}>
                        {vendor.name}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        ID: {vendor.id}
                      </Typography>
                    </TableCell>
                    <TableCell>{vendor.category}</TableCell>
                    <TableCell align="center">
                      {vendor.activeProjects}
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{ fontFamily: "var(--font-geist-mono)" }}
                    >
                      ${vendor.spend.toLocaleString()}
                    </TableCell>
                    <TableCell align="center">
                      <StatusChip label={vendor.status} />
                    </TableCell>
                    <TableCell align="center">
                      <IconButton>
                        <MoreVert />
                      </IconButton>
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
              bgcolor: "background.default",
              justifyContent: "space-between",
            }}
          >
            <Typography>Showing 1 to 5 of 142 entries</Typography>
            <Typography>Prev · 1 · 2 · 3 · Next</Typography>
          </Stack>
        </CardContent>
      </Card>
    </AppShell>
  );
}
