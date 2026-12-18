"use client";
import { useState, useEffect } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  Chip,
  Drawer,
  Stack,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { AppShell } from "../components/AppShell";
import { labels, useAppState, type Role } from "../state/AppState";
import { requestJson } from "../lib/api";

type Review = {
  id: string;
  kind: string;
  role: Role;
  submitterName: string;
  createdAt: string;
  decidedAt?: string;
  comment?: string;
  status: "SUBMITTED" | "APPROVED" | "REJECTED";
  payload: Record<string, unknown>;
  canDecide: boolean;
};
function summary(row: Review) {
  const p = row.payload;
  return String(
    p.vendorName || p.stockItemId || p.agreementId || p.invoiceNumber || "",
  );
}
export default function Approvals() {
  const { notify, persona, isOperationBusy, runOperation, setProfitLoss } =
    useAppState();
  const [rows, setRows] = useState<Review[]>();
  const [selected, setSelected] = useState<Review>();
  const [comment, setComment] = useState("");
  const [tab, setTab] = useState(0);
  const [revision, reload] = useState(0);
  const busy = isOperationBusy("review");
  useEffect(() => {
    let current = true;
    requestJson<Review[]>("/approvals", "GET")
      .then((next) => {
        if (current) setRows(next);
      })
      .catch(() => notify("Could not load approvals", "error"));
    return () => {
      current = false;
    };
  }, [notify, revision]);
  async function decide(action: "approve" | "reject") {
    if (!selected) return;
    try {
      await runOperation("review", () =>
        requestJson("/approvals/" + selected.id + "/" + action, "POST", {
          comment: comment.trim(),
        }),
      );
      notify(
        action === "approve" ? "Approved and posted" : "Request rejected",
        "success",
      );
      setProfitLoss(null);
      setSelected(undefined);
      reload((n) => n + 1);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Unable to decide", "error");
    }
  }
  const visible = rows?.filter(
    (r) => (r.status === "SUBMITTED") === (tab === 0),
  );
  return (
    <AppShell>
      <Stack spacing={2} sx={{ mt: 3 }}>
        <Stack direction="row" sx={{ justifyContent: "space-between" }}>
          <Typography variant="h1">
            {["Owner", "Approver"].includes(persona)
              ? "Approvals"
              : "My submissions"}
          </Typography>
          <Button onClick={() => reload((n) => n + 1)}>Refresh</Button>
        </Stack>
        <Tabs value={tab} onChange={(_, value) => setTab(value)}>
          <Tab label="Pending" />
          <Tab label="History" />
        </Tabs>
        <Card sx={{ overflowX: "auto" }}>
          <Table>
            <TableHead>
              <TableRow>
                {[
                  "Submitter",
                  "Request",
                  "Amount / quantity",
                  "Reviewer",
                  "Status",
                  "",
                ].map((h) => (
                  <TableCell key={h}>{h}</TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {visible?.map((row) => (
                <TableRow key={row.id}>
                  <TableCell>
                    {row.submitterName}
                    <Typography variant="body2">{labels[row.role]}</Typography>
                  </TableCell>
                  <TableCell>
                    {row.kind}
                    <Typography variant="body2">{summary(row)}</Typography>
                  </TableCell>
                  <TableCell>
                    {row.payload.quantity
                      ? "Qty " + row.payload.quantity
                      : row.payload.amount || row.payload.totalAmount
                        ? "INR " +
                          (row.payload.amount || row.payload.totalAmount)
                        : "See details"}
                    {Number(row.payload.amount ?? row.payload.totalAmount) >=
                      100000 && (
                      <Chip size="small" color="warning" label="High value" />
                    )}
                  </TableCell>
                  <TableCell>
                    {row.role === "SITE_MANAGER"
                      ? "Approver or Owner"
                      : "Owner"}
                  </TableCell>
                  <TableCell>
                    <Chip
                      size="small"
                      label={row.status}
                      color={
                        row.status === "SUBMITTED"
                          ? "warning"
                          : row.status === "APPROVED"
                            ? "success"
                            : "error"
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Button
                      onClick={() => {
                        setSelected(row);
                        setComment("");
                      }}
                    >
                      {row.canDecide ? "Review" : "Details"}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {!visible?.length && (
            <Typography sx={{ p: 3 }}>
              {rows ? "No requests in this view." : "Loading requests..."}
            </Typography>
          )}
        </Card>
      </Stack>
      <Drawer
        open={Boolean(selected)}
        anchor="right"
        onClose={() => !busy && setSelected(undefined)}
      >
        {selected && (
          <Stack
            spacing={2}
            sx={{ width: "min(460px,100vw)", p: 3, overflowWrap: "anywhere" }}
          >
            <Typography variant="h2">{selected.kind}</Typography>
            <Typography>
              {selected.submitterName} ·{" "}
              {new Date(selected.createdAt).toLocaleString()}
            </Typography>
            {Object.entries(selected.payload)
              .filter(
                ([key, value]) =>
                  value !== null &&
                  ![
                    "creatorRole",
                    "createdBy",
                    "status",
                    "projectId",
                    "tenantId",
                  ].includes(key),
              )
              .map(([key, value]) => (
                <Box key={key}>
                  <Typography variant="caption" color="text.secondary">
                    {key.replace(/[A-Z]/g, (c) => " " + c).toUpperCase()}
                  </Typography>
                  <Typography>
                    {typeof value === "object"
                      ? JSON.stringify(value)
                      : String(value)}
                  </Typography>
                </Box>
              ))}
            {selected.comment && (
              <Alert severity="info">{selected.comment}</Alert>
            )}
            {selected.canDecide && (
              <>
                <TextField
                  multiline
                  label="Comment (required to reject)"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                />
                <Button
                  variant="contained"
                  disabled={busy}
                  onClick={() => decide("approve")}
                >
                  Approve and post
                </Button>
                <Button
                  variant="outlined"
                  color="error"
                  disabled={busy || !comment.trim()}
                  onClick={() => decide("reject")}
                >
                  Reject
                </Button>
              </>
            )}
            <Button disabled={busy} onClick={() => setSelected(undefined)}>
              Close
            </Button>
          </Stack>
        )}
      </Drawer>
    </AppShell>
  );
}
