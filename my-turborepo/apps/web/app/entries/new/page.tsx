"use client";

import { CloudUpload, Description, Info, Payments } from "@mui/icons-material";
import {
  Autocomplete,
  Box,
  Button,
  Card,
  CardContent,
  Grid,
  MenuItem,
  Radio,
  Stack,
  Step,
  StepLabel,
  Stepper,
  TextField,
  Typography,
} from "@mui/material";
import { DatePicker } from "@mui/x-date-pickers";
import dayjs, { Dayjs } from "dayjs";
import { FormEvent, useState } from "react";
import { AppShell } from "../../components/AppShell";
import { createAndSubmitEntry } from "../../lib/api";
import { categories, vendors } from "../../lib/mockData";
import type { CostType, EntryType } from "../../lib/types";
import { useAppState } from "../../state/AppState";
import { steelStone } from "../../theme/steelStoneTheme";

const steps = ["Basic Info", "Financials", "Details"];

export default function NewEntryPage() {
  const { projectId, activeProjectName, persona, notify } = useAppState();
  const [activeStep, setActiveStep] = useState(0);
  const [vendorName, setVendorName] = useState("");
  const [category, setCategory] = useState(categories[2]?.code ?? "03-0000");
  const [entryType, setEntryType] = useState<EntryType>("EXPENSE");
  const [costType, setCostType] = useState<CostType>("MATERIAL");
  const [amount, setAmount] = useState("");
  const [entryDate, setEntryDate] = useState<Dayjs | null>(dayjs());
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (activeStep !== 2 || busy) return;
    setBusy(true);
    try {
      const entry = await createAndSubmitEntry({
        projectId,
        notes: notes.trim(),
        partyId: vendorName.toLowerCase().replaceAll(" ", "-") || "vendor",
        vendorName,
        ledgerCategoryId: category,
        entryType,
        costType,
        amount: Number(amount),
        entryDate:
          entryDate?.format("YYYY-MM-DD") ?? dayjs().format("YYYY-MM-DD"),
      });
      notify(
        entry.status === "APPROVED"
          ? "Entry posted to the ledger"
          : "Entry submitted for approval",
        "success",
      );
      setActiveStep(0);
      setAmount("");
      setNotes("");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Failed to submit entry",
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <Card
        sx={{
          maxWidth: 980,
          mx: "auto",
          mt: 3,
          position: "relative",
          overflow: "hidden",
        }}
      >
        <Box sx={{ height: 4, bgcolor: "primary.main" }} />
        <CardContent sx={{ p: { xs: 3, md: 5 } }}>
          <Box sx={{ pb: 3, mb: 4, borderBottom: 1, borderColor: "divider" }}>
            <Typography variant="h1" sx={{ fontSize: { xs: 36, md: 42 } }}>
              New Ledger Entry
            </Typography>
            <Typography color="text.secondary">
              Create a new financial record for {activeProjectName}.
            </Typography>
          </Box>
          <Stepper activeStep={activeStep} alternativeLabel sx={{ mb: 5 }}>
            {steps.map((label) => (
              <Step key={label}>
                <StepLabel>{label}</StepLabel>
              </Step>
            ))}
          </Stepper>
          <Box component="form" onSubmit={submit}>
            {activeStep === 0 ? (
              <Stack spacing={3}>
                <Typography variant="h3">
                  <Info color="primary" /> Project Details
                </Typography>
                <Grid container spacing={3}>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <TextField
                      label="Project"
                      value={activeProjectName}
                      fullWidth
                      disabled
                    />
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Autocomplete
                      options={vendors.map((vendor) => vendor.name)}
                      freeSolo
                      inputValue={vendorName}
                      onInputChange={(_, value) => setVendorName(value)}
                      renderInput={(params) => (
                        <TextField {...params} label="Vendor / Contractor" />
                      )}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <TextField
                      label="Cost Category"
                      select
                      value={category}
                      onChange={(event) => setCategory(event.target.value)}
                      fullWidth
                    >
                      {categories.map((item) => (
                        <MenuItem key={item.code} value={item.code}>
                          {item.code} {item.name}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Grid>
                </Grid>
              </Stack>
            ) : null}
            {activeStep === 1 ? (
              <Stack spacing={3}>
                <Typography variant="h3">
                  <Payments color="primary" /> Financial Metrics
                </Typography>
                <Grid container spacing={3}>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <Typography sx={{ mb: 1, fontWeight: 700 }}>
                      Entry Type
                    </Typography>
                    <Stack direction="row" spacing={2}>
                      {(["EXPENSE", "INCOME"] as EntryType[]).map((type) => (
                        <Button
                          key={type}
                          variant={
                            entryType === type ? "contained" : "outlined"
                          }
                          onClick={() => setEntryType(type)}
                          startIcon={<Radio checked={entryType === type} />}
                          fullWidth
                        >
                          {type === "INCOME" ? "Revenue" : "Expense"}
                        </Button>
                      ))}
                    </Stack>
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <DatePicker
                      label="Date Incurred"
                      value={entryDate}
                      onChange={setEntryDate}
                      slotProps={{ textField: { fullWidth: true } }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <TextField
                      label="Cost Type"
                      select
                      value={costType}
                      onChange={(event) =>
                        setCostType(event.target.value as CostType)
                      }
                      fullWidth
                    >
                      <MenuItem value="MATERIAL">Materials</MenuItem>
                      <MenuItem value="LABOR">Labor</MenuItem>
                      <MenuItem value="OTHER">Other</MenuItem>
                    </TextField>
                  </Grid>
                  <Grid size={{ xs: 12, md: 6 }}>
                    <TextField
                      label="Amount"
                      type="number"
                      value={amount}
                      onChange={(event) => setAmount(event.target.value)}
                      fullWidth
                    />
                  </Grid>
                </Grid>
              </Stack>
            ) : null}
            {activeStep === 2 ? (
              <Stack spacing={3}>
                <Typography variant="h3">
                  <Description color="primary" /> Supporting Details
                </Typography>
                <TextField
                  label="Description / Notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  multiline
                  minRows={4}
                  slotProps={{ htmlInput: { maxLength: 300 } }}
                  fullWidth
                />
                <Box
                  sx={{
                    border: 2,
                    borderStyle: "dashed",
                    borderColor: "divider",
                    borderRadius: 2,
                    p: 5,
                    textAlign: "center",
                    bgcolor: steelStone.surfaceContainerLow,
                  }}
                >
                  <CloudUpload color="primary" sx={{ fontSize: 44 }} />
                  <Typography sx={{ fontWeight: 700 }}>
                    Attachment placeholder
                  </Typography>
                  <Typography color="text.secondary">
                    File upload is UI-only in this pass.
                  </Typography>
                </Box>
              </Stack>
            ) : null}
            <Stack
              direction="row"
              sx={{
                mt: 5,
                pt: 3,
                borderTop: 1,
                borderColor: "divider",
                justifyContent: "space-between",
              }}
            >
              <Button color="inherit" href="/">
                Cancel
              </Button>
              <Stack direction="row" spacing={2}>
                {activeStep > 0 ? (
                  <Button
                    variant="outlined"
                    onClick={() => setActiveStep((step) => step - 1)}
                  >
                    Back
                  </Button>
                ) : null}
                {activeStep < steps.length - 1 ? (
                  <Button
                    variant="contained"
                    disabled={
                      !vendorName.trim() ||
                      (activeStep === 1 &&
                        (!entryDate?.isValid() || !(Number(amount) > 0)))
                    }
                    onClick={() => setActiveStep((step) => step + 1)}
                  >
                    Next Step
                  </Button>
                ) : (
                  <>
                    <Button type="submit" variant="contained" disabled={busy}>
                      {persona === "Site Manager"
                        ? "Submit for approval"
                        : "Post entry"}
                    </Button>
                  </>
                )}
              </Stack>
            </Stack>
          </Box>
        </CardContent>
      </Card>
    </AppShell>
  );
}
