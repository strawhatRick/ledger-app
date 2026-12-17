"use client";

import {
  Assignment,
  CheckCircleOutlined,
  ExpandMore,
  Payments,
  ReceiptLong,
  Send,
} from "@mui/icons-material";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  Grid,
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
import { useState } from "react";
import { AppShell } from "../../components/AppShell";
import {
  createVendorConsignment,
  createVendorPayment,
  getVendorBalance,
  receiveVendorInvoice,
  type VendorBalance,
} from "../../lib/api";
import { useAppState } from "../../state/AppState";

const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(value);

export default function VendorPaymentsPage() {
  const { tenantId, projectId, activeProjectName, runOperation, notify } = useAppState();
  const [vendorId, setVendorId] = useState("");
  const [consignmentId, setConsignmentId] = useState("");
  const [reference, setReference] = useState("");
  const [liabilityAmount, setLiabilityAmount] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [taxTreatment, setTaxTreatment] = useState<"GST_APPLICABLE" | "GST_NOT_APPLICABLE" | "GST_PENDING">("GST_NOT_APPLICABLE");
  const [taxableBase, setTaxableBase] = useState("");
  const [cgstAmount, setCgstAmount] = useState("0");
  const [sgstAmount, setSgstAmount] = useState("0");
  const [igstAmount, setIgstAmount] = useState("0");
  const [totalAmount, setTotalAmount] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [balance, setBalance] = useState<VendorBalance | null>(null);
  const [message, setMessage] = useState<{ severity: "error" | "success"; text: string } | null>(null);

  const today = new Date().toISOString().slice(0, 10);

  async function refreshBalance() {
    if (!vendorId.trim()) return;
    try {
      setBalance(await getVendorBalance(tenantId, projectId, vendorId.trim()));
      setMessage(null);
    } catch (error) {
      setMessage({ severity: "error", text: error instanceof Error ? error.message : "Unable to load vendor balance" });
    }
  }

  async function submitConsignment() {
    try {
      const result = await runOperation("vendor-consignment-create", () =>
        createVendorConsignment(
          { tenantId, projectId, vendorId: vendorId.trim(), reference: reference.trim(), liabilityAmount, receivedAt: today },
          { tenantId, idempotencyKey: crypto.randomUUID() },
        ),
      );
      setConsignmentId(result.id);
      notify("Vendor consignment recorded", "success");
      await refreshBalance();
    } catch (error) {
      setMessage({ severity: "error", text: error instanceof Error ? error.message : "Unable to record consignment" });
    }
  }

  async function submitInvoice() {
    try {
      await runOperation("vendor-invoice-create", () =>
        receiveVendorInvoice(
          { consignmentId: consignmentId.trim(), invoiceNumber: invoiceNumber.trim(), invoiceDate: today, receivedAt: today, taxTreatment, taxableBase, cgstAmount, sgstAmount, igstAmount, totalAmount },
          { tenantId, idempotencyKey: crypto.randomUUID() },
        ),
      );
      notify("Vendor invoice received and liability flag reconciled", "success");
      await refreshBalance();
    } catch (error) {
      setMessage({ severity: "error", text: error instanceof Error ? error.message : "Unable to receive invoice" });
    }
  }

  async function submitPayment() {
    try {
      await runOperation("vendor-payment-create", () =>
        createVendorPayment(
          { tenantId, projectId, vendorId: vendorId.trim(), amount: paymentAmount, paidAt: today },
          { tenantId, idempotencyKey: crypto.randomUUID() },
        ),
      );
      notify("Vendor payment recorded using FIFO allocation", "success");
      await refreshBalance();
    } catch (error) {
      setMessage({ severity: "error", text: error instanceof Error ? error.message : "Unable to record payment" });
    }
  }

  return (
    <AppShell>
      <Stack spacing={3} sx={{ mt: 2, mb: 4 }}>
        <Box>
          <Typography variant="h1" sx={{ fontSize: { xs: 36, md: 42 } }}>Vendor Accounting</Typography>
          <Typography color="text.secondary">{activeProjectName} · Consignments, invoices, payments, and unbilled liabilities</Typography>
        </Box>
        {message ? <Alert severity={message.severity}>{message.text}</Alert> : null}
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, lg: 5 }}>
            <Card>
              <CardContent>
                <Stack spacing={2}>
                  <Typography variant="h3">Vendor context</Typography>
                  <TextField label="Vendor ID" value={vendorId} onChange={(event) => setVendorId(event.target.value)} fullWidth />
                  <Button variant="outlined" onClick={refreshBalance} disabled={!vendorId.trim()}>Load vendor balance</Button>
                  <Divider />
                  <Accordion defaultExpanded>
                    <AccordionSummary expandIcon={<ExpandMore />}><Stack direction="row" spacing={1} sx={{ alignItems: "center" }}><Assignment fontSize="small" /><Typography>Consignment liability</Typography></Stack></AccordionSummary>
                    <AccordionDetails>
                      <Stack spacing={2}>
                        <TextField label="Consignment reference" value={reference} onChange={(event) => setReference(event.target.value)} fullWidth />
                        <TextField label="Calculated liability" type="number" value={liabilityAmount} onChange={(event) => setLiabilityAmount(event.target.value)} fullWidth />
                        <Button variant="contained" onClick={submitConsignment} disabled={!vendorId || !reference || !liabilityAmount}>Record consignment</Button>
                        {consignmentId ? <Chip label={`Consignment: ${consignmentId}`} size="small" /> : null}
                      </Stack>
                    </AccordionDetails>
                  </Accordion>
                  <Accordion>
                    <AccordionSummary expandIcon={<ExpandMore />}><Stack direction="row" spacing={1} sx={{ alignItems: "center" }}><ReceiptLong fontSize="small" /><Typography>Receive vendor invoice</Typography></Stack></AccordionSummary>
                    <AccordionDetails>
                      <Stack spacing={2}>
                        <TextField label="Consignment ID" value={consignmentId} onChange={(event) => setConsignmentId(event.target.value)} fullWidth />
                        <TextField label="Invoice number" value={invoiceNumber} onChange={(event) => setInvoiceNumber(event.target.value)} fullWidth />
                        <TextField select label="Tax treatment" value={taxTreatment} onChange={(event) => setTaxTreatment(event.target.value as typeof taxTreatment)} fullWidth>
                          <MenuItem value="GST_NOT_APPLICABLE">No tax component</MenuItem>
                          <MenuItem value="GST_APPLICABLE">GST applicable</MenuItem>
                          <MenuItem value="GST_PENDING">GST pending</MenuItem>
                        </TextField>
                        <Grid container spacing={1}>
                          <Grid size={{ xs: 12, sm: 6 }}><TextField label="Taxable base" type="number" value={taxableBase} onChange={(event) => setTaxableBase(event.target.value)} fullWidth /></Grid>
                          <Grid size={{ xs: 4, sm: 2 }}><TextField label="CGST" type="number" value={cgstAmount} onChange={(event) => setCgstAmount(event.target.value)} fullWidth /></Grid>
                          <Grid size={{ xs: 4, sm: 2 }}><TextField label="SGST" type="number" value={sgstAmount} onChange={(event) => setSgstAmount(event.target.value)} fullWidth /></Grid>
                          <Grid size={{ xs: 4, sm: 2 }}><TextField label="IGST" type="number" value={igstAmount} onChange={(event) => setIgstAmount(event.target.value)} fullWidth /></Grid>
                        </Grid>
                        <TextField label="Invoice total" type="number" value={totalAmount} onChange={(event) => setTotalAmount(event.target.value)} fullWidth />
                        <Button variant="contained" onClick={submitInvoice} disabled={!consignmentId || !invoiceNumber || !taxableBase || !totalAmount}>Receive invoice</Button>
                      </Stack>
                    </AccordionDetails>
                  </Accordion>
                  <Accordion>
                    <AccordionSummary expandIcon={<ExpandMore />}><Stack direction="row" spacing={1} sx={{ alignItems: "center" }}><Payments fontSize="small" /><Typography>Record payment</Typography></Stack></AccordionSummary>
                    <AccordionDetails>
                      <Stack spacing={2}>
                        <TextField label="Payment amount" type="number" value={paymentAmount} onChange={(event) => setPaymentAmount(event.target.value)} fullWidth />
                        <Button variant="contained" startIcon={<Send />} onClick={submitPayment} disabled={!vendorId || !paymentAmount}>Record FIFO payment</Button>
                      </Stack>
                    </AccordionDetails>
                  </Accordion>
                </Stack>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, lg: 7 }}>
            <Card sx={{ overflow: "hidden" }}>
              <CardContent>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ justifyContent: "space-between" }}>
                  <Box><Typography variant="h3">Vendor balance</Typography><Typography color="text.secondary">FIFO allocation by consignment receipt date</Typography></Box>
                  <Chip label={balance?.totalUnbilledPaid ? `${money(balance.totalUnbilledPaid)} unbilled` : "No unbilled liability"} color={balance?.totalUnbilledPaid ? "warning" : "success"} />
                </Stack>
                {balance ? (
                  <>
                    <Grid container spacing={2} sx={{ my: 2 }}>
                      <Grid size={{ xs: 12, sm: 4 }}><Typography variant="body2" color="text.secondary">Liability</Typography><Typography variant="h3">{money(balance.totalLiability)}</Typography></Grid>
                      <Grid size={{ xs: 12, sm: 4 }}><Typography variant="body2" color="text.secondary">Paid</Typography><Typography variant="h3">{money(balance.totalPaid)}</Typography></Grid>
                      <Grid size={{ xs: 12, sm: 4 }}><Typography variant="body2" color="text.secondary">Outstanding</Typography><Typography variant="h3">{money(balance.totalOutstanding)}</Typography></Grid>
                    </Grid>
                    <Box sx={{ overflowX: "auto", mx: -2.5 }}>
                      <Table>
                        <TableHead><TableRow><TableCell>Reference</TableCell><TableCell>Invoice</TableCell><TableCell align="right">Liability</TableCell><TableCell align="right">Paid</TableCell><TableCell align="right">Outstanding</TableCell><TableCell>Flag</TableCell></TableRow></TableHead>
                        <TableBody>{balance.consignments.map((item) => <TableRow key={item.consignmentId}><TableCell>{item.reference}</TableCell><TableCell>{item.invoiceReceived ? <Chip size="small" color="success" label="Received" /> : <Chip size="small" color="warning" label="Pending" />}</TableCell><TableCell align="right">{money(item.liabilityAmount)}</TableCell><TableCell align="right">{money(item.paidAmount)}</TableCell><TableCell align="right">{money(item.outstandingAmount)}</TableCell><TableCell>{item.unbilledPaidAmount > 0 ? <Chip size="small" color="warning" label={`${money(item.unbilledPaidAmount)} unbilled`} /> : <CheckCircleOutlined color="success" fontSize="small" />}</TableCell></TableRow>)}</TableBody>
                      </Table>
                    </Box>
                  </>
                ) : <Typography color="text.secondary" sx={{ mt: 4 }}>Load a vendor to see consignments and outstanding payable.</Typography>}
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </Stack>
    </AppShell>
  );
}
