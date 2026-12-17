"use client";

import {
  AccountBalanceWallet,
  CheckCircleOutlined,
  InfoOutlined,
  Refresh,
  Send,
} from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  Grid,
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
import { AppShell } from "../../components/AppShell";
import {
  createCustomerPayment,
  getCustomerAgreementBalance,
  type CustomerAgreementBalance,
  type CustomerPaymentResult,
} from "../../lib/api";
import { useAppState } from "../../state/AppState";

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);

export default function CustomerPaymentsPage() {
  const { tenantId, runOperation, notify } = useAppState();
  const [agreementId, setAgreementId] = useState("");
  const [amount, setAmount] = useState("");
  const [receivedAt, setReceivedAt] = useState(new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState("");
  const [balance, setBalance] = useState<CustomerAgreementBalance | null>(null);
  const [result, setResult] = useState<CustomerPaymentResult | null>(null);
  const [error, setError] = useState("");

  async function loadBalance() {
    if (!agreementId.trim()) return;
    setError("");
    try {
      const nextBalance = await runOperation("customer-agreement-balance", () =>
        getCustomerAgreementBalance(agreementId.trim()),
      );
      setBalance(nextBalance);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load agreement");
    }
  }

  async function submitPayment() {
    if (!agreementId.trim() || !amount) {
      setError("Agreement ID and payment amount are required");
      return;
    }
    setError("");
    setResult(null);
    try {
      const payment = await runOperation("customer-payment-submit", () =>
        createCustomerPayment(
          {
            agreementId: agreementId.trim(),
            amount,
            receivedAt,
            reference: reference || undefined,
          },
          {
            tenantId,
            idempotencyKey: crypto.randomUUID(),
          },
        ),
      );
      setResult(payment);
      notify("Customer payment recorded and invoice generated", "success");
      await loadBalance();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to record payment");
    }
  }

  return (
    <AppShell>
      <Stack spacing={3} sx={{ mt: 2, mb: 4 }}>
        <Box>
          <Typography variant="h1" sx={{ fontSize: { xs: 36, md: 42 } }}>
            Customer Payments
          </Typography>
          <Typography color="text.secondary">
            Record receipts against agreement milestones and monitor GST liability.
          </Typography>
        </Box>

        {error ? <Alert severity="error">{error}</Alert> : null}

        <Grid container spacing={3}>
          <Grid size={{ xs: 12, lg: 5 }}>
            <Card>
              <CardContent>
                <Stack spacing={2.5}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                    <AccountBalanceWallet color="primary" />
                    <Typography variant="h3">Record Receipt</Typography>
                  </Stack>
                  <TextField
                    label="Customer agreement ID"
                    value={agreementId}
                    onChange={(event) => setAgreementId(event.target.value)}
                    helperText="Use the agreement ID from the customer record."
                    fullWidth
                  />
                  <Button
                    variant="outlined"
                    startIcon={<Refresh />}
                    onClick={loadBalance}
                    disabled={!agreementId.trim()}
                  >
                    Load Agreement Balance
                  </Button>
                  <Divider />
                  <TextField
                    label="Payment received"
                    type="number"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    slotProps={{ htmlInput: { min: 0, step: "0.01" } }}
                    fullWidth
                  />
                  <TextField
                    label="Receipt date"
                    type="date"
                    value={receivedAt}
                    onChange={(event) => setReceivedAt(event.target.value)}
                    slotProps={{ inputLabel: { shrink: true } }}
                    fullWidth
                  />
                  <TextField
                    label="Payment reference"
                    value={reference}
                    onChange={(event) => setReference(event.target.value)}
                    placeholder="Bank reference, cheque, or receipt note"
                    fullWidth
                  />
                  <Alert severity="info" icon={<InfoOutlined />}>
                    GST treatment is determined by the immutable declaration attached to the agreement. The invoice is generated at receipt time.
                  </Alert>
                  <Button
                    variant="contained"
                    size="large"
                    startIcon={<Send />}
                    onClick={submitPayment}
                    disabled={!agreementId.trim() || !amount}
                  >
                    Record Payment & Generate Invoice
                  </Button>
                </Stack>
              </CardContent>
            </Card>
          </Grid>

          <Grid size={{ xs: 12, lg: 7 }}>
            <Stack spacing={3}>
              {balance ? (
                <Card>
                  <CardContent>
                    <Stack spacing={2}>
                      <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ justifyContent: "space-between" }}>
                        <Box>
                          <Typography variant="h3">Agreement Balance</Typography>
                          <Typography color="text.secondary">{balance.agreementId}</Typography>
                        </Box>
                        <Chip
                          color={balance.pendingGstLiability > 0 ? "warning" : "success"}
                          label={balance.pendingGstLiability > 0 ? "GST liability pending" : "GST clear"}
                        />
                      </Stack>
                      <Grid container spacing={2}>
                        <Grid size={{ xs: 12, sm: 4 }}>
                          <Typography variant="body2" color="text.secondary">Contract value</Typography>
                          <Typography variant="h3">{money(balance.totalContractValue)}</Typography>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 4 }}>
                          <Typography variant="body2" color="text.secondary">Total received</Typography>
                          <Typography variant="h3">{money(balance.totalReceived)}</Typography>
                        </Grid>
                        <Grid size={{ xs: 12, sm: 4 }}>
                          <Typography variant="body2" color="text.secondary">Pending GST</Typography>
                          <Typography variant="h3" color={balance.pendingGstLiability > 0 ? "warning.dark" : "success.dark"}>
                            {money(balance.pendingGstLiability)}
                          </Typography>
                        </Grid>
                      </Grid>
                    </Stack>
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardContent>
                    <Typography variant="h3">Agreement balance</Typography>
                    <Typography color="text.secondary" sx={{ mt: 1 }}>
                      Load an agreement to see milestone dues and GST liability.
                    </Typography>
                  </CardContent>
                </Card>
              )}

              {balance ? (
                <Card sx={{ overflow: "hidden" }}>
                  <CardContent sx={{ p: 0 }}>
                    <Box sx={{ p: 2.5 }}>
                      <Typography variant="h3">Milestone Requirement Stack</Typography>
                    </Box>
                    <Box sx={{ overflowX: "auto" }}>
                      <Table>
                        <TableHead>
                          <TableRow>
                            <TableCell>Milestone</TableCell>
                            <TableCell>Due date</TableCell>
                            <TableCell align="right">Base due</TableCell>
                            <TableCell align="right">Paid</TableCell>
                            <TableCell align="right">Outstanding</TableCell>
                            <TableCell>Status</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {balance.milestones.map((milestone) => (
                            <TableRow key={milestone.milestoneId}>
                              <TableCell>
                                <Typography sx={{ fontWeight: 800 }}>{milestone.title}</Typography>
                                <Typography variant="body2" color="text.secondary">{milestone.constructionStage}</Typography>
                              </TableCell>
                              <TableCell>{new Date(milestone.dueDate).toLocaleDateString()}</TableCell>
                              <TableCell align="right">{money(milestone.baseAmount)}</TableCell>
                              <TableCell align="right">{money(milestone.paidBase)}</TableCell>
                              <TableCell align="right">{money(milestone.baseOutstanding)}</TableCell>
                              <TableCell><Chip size="small" label={milestone.status} /></TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </Box>
                  </CardContent>
                </Card>
              ) : null}

              {result ? (
                <Alert severity={result.gstLiabilityPending ? "warning" : "success"} icon={<CheckCircleOutlined />}>
                  Invoice <strong>{result.invoiceNumber}</strong> generated. {result.gstLiabilityPending ? `${money(result.pendingGstLiability)} GST liability remains pending.` : "GST was included and recorded with the receipt."}
                </Alert>
              ) : null}
            </Stack>
          </Grid>
        </Grid>
      </Stack>
    </AppShell>
  );
}
