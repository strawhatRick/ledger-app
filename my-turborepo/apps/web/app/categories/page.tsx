"use client";

import { Add, FilterList, MoreVert, ViewColumn } from "@mui/icons-material";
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
import { categories } from "../lib/mockData";

export default function CategoriesPage() {
  return (
    <AppShell>
      <Stack
        direction={{ xs: "column", md: "row" }}
        spacing={2}
        sx={{
          mt: 2,
          mb: 4,
          pb: 2,
          borderBottom: 1,
          borderColor: "divider",
          justifyContent: "space-between",
        }}
      >
        <Box>
          <Typography variant="h1" sx={{ fontSize: { xs: 36, md: 42 } }}>
            Ledger Categories (sample)
          </Typography>
          <Typography color="text.secondary">
            Manage standard cost codes and grouping structures for project
            accounting.
          </Typography>
        </Box>
        <Button disabled variant="contained" startIcon={<Add />}>
          New Category
        </Button>
      </Stack>
      <Card>
        <CardContent sx={{ p: 0 }}>
          <Stack
            direction="row"
            sx={{
              p: 2,
              borderBottom: 1,
              borderColor: "divider",
              justifyContent: "space-between",
            }}
          >
            <Stack direction="row" spacing={1}>
              <Button startIcon={<FilterList />}>Filter</Button>
              <Button startIcon={<ViewColumn />}>Columns</Button>
            </Stack>
            <Typography color="text.secondary">120 Categories total</Typography>
          </Stack>
          <Box sx={{ overflowX: "auto" }}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Cost Code</TableCell>
                  <TableCell>Category Name</TableCell>
                  <TableCell>Parent Group</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right" />
                </TableRow>
              </TableHead>
              <TableBody>
                {categories.map((category) => (
                  <TableRow hover key={category.code}>
                    <TableCell
                      sx={{
                        fontFamily: "var(--font-geist-mono)",
                        pl: category.parent === "03-0000" ? 6 : 3,
                      }}
                    >
                      {category.code}
                    </TableCell>
                    <TableCell>{category.name}</TableCell>
                    <TableCell>{category.parent}</TableCell>
                    <TableCell>
                      <StatusChip label={category.status} />
                    </TableCell>
                    <TableCell align="right">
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
            spacing={3}
            sx={{
              p: 2,
              bgcolor: "background.default",
              justifyContent: "flex-end",
            }}
          >
            <Typography>Rows per page: 25</Typography>
            <Typography>1-6 of 120</Typography>
          </Stack>
        </CardContent>
      </Card>
    </AppShell>
  );
}
