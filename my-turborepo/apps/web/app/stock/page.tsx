"use client";

import {
  AddBox,
  CheckCircleOutlined,
  CompareArrows,
  DeleteSweep,
  Inventory2,
  LocalShipping,
  RemoveCircleOutlined,
  Replay,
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
import { AppShell } from "../components/AppShell";
import {
  adjustStock,
  createStockItem,
  createStockLocation,
  getStockBalance,
  returnStock,
  transferStock,
  wasteStock,
} from "../lib/api";
import { useAppState } from "../state/AppState";

export default function StockPage() {
  const {
    persona,
    tenantId,
    projectId,
    activeProjectName,
    runOperation,
    notify,
  } = useAppState();
  const [stockItemId, setStockItemId] = useState("");
  const [locationId, setLocationId] = useState("");
  const [destinationLocationId, setDestinationLocationId] = useState("");
  const [sku, setSku] = useState("");
  const [itemName, setItemName] = useState("");
  const [uom, setUom] = useState("BAG");
  const [locationName, setLocationName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unitCost, setUnitCost] = useState("");
  const [reference, setReference] = useState("");
  const [direction, setDirection] = useState<"INCREASE" | "DECREASE">(
    "INCREASE",
  );
  const [balance, setBalance] = useState<Awaited<
    ReturnType<typeof getStockBalance>
  > | null>(null);
  const [message, setMessage] = useState<{
    severity: "error" | "success";
    text: string;
  } | null>(null);

  const operationOptions = () => ({
    tenantId,
    idempotencyKey: crypto.randomUUID(),
  });
  const movementInput = () => ({
    projectId,
    stockItemId: stockItemId.trim(),
    locationId: locationId.trim(),
    quantity,
    reference: reference || undefined,
  });

  async function refreshBalance() {
    if (!stockItemId || !locationId) return;
    try {
      setBalance(await getStockBalance(projectId, stockItemId, locationId));
      setMessage(null);
    } catch (error) {
      setMessage({
        severity: "error",
        text:
          error instanceof Error
            ? error.message
            : "Unable to load stock balance",
      });
    }
  }

  async function runMovement(label: string, operation: () => Promise<unknown>) {
    try {
      const result = await runOperation(label, operation);
      if (result && typeof result === "object" && "required" in result) {
        notify("Pending review: " + result.required, "info");
        return;
      }
      notify("Stock movement recorded", "success");
      await refreshBalance();
    } catch (error) {
      setMessage({
        severity: "error",
        text:
          error instanceof Error
            ? error.message
            : "Unable to record stock movement",
      });
    }
  }

  return (
    <AppShell>
      <Stack spacing={3} sx={{ mt: 2, mb: 4 }}>
        <Box>
          <Typography variant="h1" sx={{ fontSize: { xs: 36, md: 42 } }}>
            Stock Maintenance
          </Typography>
          <Typography color="text.secondary">
            {activeProjectName} · FIFO inventory by project location
          </Typography>
        </Box>
        {persona !== "Owner" && (
          <Alert severity="info">
            {persona === "Site Manager"
              ? "All movements require an Approver or Owner."
              : "Receipts post immediately. Other movements require an Owner."}
          </Alert>
        )}
        {message ? (
          <Alert severity={message.severity}>{message.text}</Alert>
        ) : null}
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, lg: 5 }}>
            <Card>
              <CardContent>
                <Stack spacing={2}>
                  <Typography variant="h3">Stock context</Typography>
                  <TextField
                    label="Stock item ID"
                    value={stockItemId}
                    onChange={(event) => setStockItemId(event.target.value)}
                    fullWidth
                  />
                  <TextField
                    label="Source location ID"
                    value={locationId}
                    onChange={(event) => setLocationId(event.target.value)}
                    fullWidth
                  />
                  <TextField
                    label="Movement reference"
                    value={reference}
                    onChange={(event) => setReference(event.target.value)}
                    placeholder="Optional site note"
                    fullWidth
                  />
                  <Button
                    variant="outlined"
                    onClick={refreshBalance}
                    disabled={!stockItemId || !locationId}
                  >
                    Load FIFO balance
                  </Button>
                  <Divider />
                  {persona !== "Site Manager" && (
                    <Accordion defaultExpanded>
                      <AccordionSummary expandIcon={<AddBox />}>
                        <Stack
                          direction="row"
                          spacing={1}
                          sx={{ alignItems: "center" }}
                        >
                          <Inventory2 fontSize="small" />
                          <Typography>Set up item and location</Typography>
                        </Stack>
                      </AccordionSummary>
                      <AccordionDetails>
                        <Stack spacing={2}>
                          {persona === "Owner" && (
                            <>
                              <TextField
                                label="SKU"
                                value={sku}
                                onChange={(event) => setSku(event.target.value)}
                                fullWidth
                              />
                              <TextField
                                label="Item name"
                                value={itemName}
                                onChange={(event) =>
                                  setItemName(event.target.value)
                                }
                                fullWidth
                              />
                              <TextField
                                label="Unit of measure"
                                value={uom}
                                onChange={(event) => setUom(event.target.value)}
                                fullWidth
                              />
                              <Button
                                variant="contained"
                                onClick={async () => {
                                  try {
                                    const result = await runOperation(
                                      "stock-item-create",
                                      () =>
                                        createStockItem(
                                          {
                                            tenantId,
                                            sku,
                                            name: itemName,
                                            unitOfMeasure: uom,
                                          },
                                          operationOptions(),
                                        ),
                                    );
                                    setStockItemId(result.id);
                                    notify("Stock item created", "success");
                                  } catch (error) {
                                    setMessage({
                                      severity: "error",
                                      text:
                                        error instanceof Error
                                          ? error.message
                                          : "Unable to create stock item",
                                    });
                                  }
                                }}
                                disabled={!sku || !itemName}
                              >
                                Create stock item
                              </Button>
                            </>
                          )}
                          <TextField
                            label="Location name"
                            value={locationName}
                            onChange={(event) =>
                              setLocationName(event.target.value)
                            }
                            fullWidth
                          />
                          <Button
                            variant="outlined"
                            onClick={async () => {
                              try {
                                const result = await runOperation(
                                  "stock-location-create",
                                  () =>
                                    createStockLocation(
                                      { projectId, name: locationName },
                                      operationOptions(),
                                    ),
                                );
                                setLocationId(result.id);
                                notify("Stock location created", "success");
                              } catch (error) {
                                setMessage({
                                  severity: "error",
                                  text:
                                    error instanceof Error
                                      ? error.message
                                      : "Unable to create stock location",
                                });
                              }
                            }}
                            disabled={!locationName}
                          >
                            Create location
                          </Button>
                        </Stack>
                      </AccordionDetails>
                    </Accordion>
                  )}
                  <Accordion>
                    <AccordionSummary expandIcon={<LocalShipping />}>
                      <Stack
                        direction="row"
                        spacing={1}
                        sx={{ alignItems: "center" }}
                      >
                        <LocalShipping fontSize="small" />
                        <Typography>Receive stock</Typography>
                      </Stack>
                    </AccordionSummary>
                    <AccordionDetails>
                      <Stack spacing={2}>
                        <TextField
                          label="Quantity"
                          type="number"
                          value={quantity}
                          onChange={(event) => setQuantity(event.target.value)}
                          fullWidth
                        />
                        <TextField
                          label="Unit cost"
                          type="number"
                          value={unitCost}
                          onChange={(event) => setUnitCost(event.target.value)}
                          fullWidth
                        />
                        <Button
                          variant="contained"
                          onClick={() =>
                            runMovement("stock-receipt-create", async () => {
                              const { createStockReceipt } =
                                await import("../lib/api");
                              return createStockReceipt(
                                {
                                  tenantId,
                                  projectId,
                                  stockItemId,
                                  locationId,
                                  quantity,
                                  unitCost,
                                  reference,
                                },
                                operationOptions(),
                              );
                            })
                          }
                          disabled={
                            !stockItemId ||
                            !locationId ||
                            !quantity ||
                            !unitCost
                          }
                        >
                          Record receipt
                        </Button>
                      </Stack>
                    </AccordionDetails>
                  </Accordion>
                  <Accordion>
                    <AccordionSummary expandIcon={<CompareArrows />}>
                      <Stack
                        direction="row"
                        spacing={1}
                        sx={{ alignItems: "center" }}
                      >
                        <CompareArrows fontSize="small" />
                        <Typography>Transfer stock</Typography>
                      </Stack>
                    </AccordionSummary>
                    <AccordionDetails>
                      <Stack spacing={2}>
                        <TextField
                          label="Destination location ID"
                          value={destinationLocationId}
                          onChange={(event) =>
                            setDestinationLocationId(event.target.value)
                          }
                          fullWidth
                        />
                        <TextField
                          label="Quantity"
                          type="number"
                          value={quantity}
                          onChange={(event) => setQuantity(event.target.value)}
                          fullWidth
                        />
                        <Button
                          variant="contained"
                          onClick={() =>
                            runMovement("stock-transfer-create", () =>
                              transferStock(
                                { ...movementInput(), destinationLocationId },
                                operationOptions(),
                              ),
                            )
                          }
                          disabled={!destinationLocationId || !quantity}
                        >
                          Transfer FIFO stock
                        </Button>
                      </Stack>
                    </AccordionDetails>
                  </Accordion>
                  <Accordion>
                    <AccordionSummary expandIcon={<RemoveCircleOutlined />}>
                      <Stack
                        direction="row"
                        spacing={1}
                        sx={{ alignItems: "center" }}
                      >
                        <RemoveCircleOutlined fontSize="small" />
                        <Typography>Consume, return, or waste</Typography>
                      </Stack>
                    </AccordionSummary>
                    <AccordionDetails>
                      <Stack spacing={2}>
                        <TextField
                          label="Quantity"
                          type="number"
                          value={quantity}
                          onChange={(event) => setQuantity(event.target.value)}
                          fullWidth
                        />
                        <Stack direction="row" spacing={1}>
                          <Button
                            variant="contained"
                            onClick={() =>
                              runMovement(
                                "stock-consumption-create",
                                async () => {
                                  const { consumeStock } =
                                    await import("../lib/api");
                                  return consumeStock(
                                    movementInput(),
                                    operationOptions(),
                                  );
                                },
                              )
                            }
                            disabled={!quantity}
                          >
                            Consume
                          </Button>
                          <Button
                            variant="outlined"
                            startIcon={<Replay />}
                            onClick={() =>
                              runMovement("stock-return-create", () =>
                                returnStock(
                                  movementInput(),
                                  operationOptions(),
                                ),
                              )
                            }
                            disabled={!quantity}
                          >
                            Return
                          </Button>
                          <Button
                            color="warning"
                            variant="outlined"
                            startIcon={<DeleteSweep />}
                            onClick={() =>
                              runMovement("stock-wastage-create", () =>
                                wasteStock(movementInput(), operationOptions()),
                              )
                            }
                            disabled={!quantity}
                          >
                            Wastage
                          </Button>
                        </Stack>
                      </Stack>
                    </AccordionDetails>
                  </Accordion>
                  <Accordion>
                    <AccordionSummary expandIcon={<CheckCircleOutlined />}>
                      <Typography>Approved adjustment</Typography>
                    </AccordionSummary>
                    <AccordionDetails>
                      <Stack spacing={2}>
                        <TextField
                          select
                          label="Direction"
                          value={direction}
                          onChange={(event) =>
                            setDirection(event.target.value as typeof direction)
                          }
                          fullWidth
                        >
                          <MenuItem value="INCREASE">Increase</MenuItem>
                          <MenuItem value="DECREASE">Decrease</MenuItem>
                        </TextField>
                        <TextField
                          label="Quantity"
                          type="number"
                          value={quantity}
                          onChange={(event) => setQuantity(event.target.value)}
                          fullWidth
                        />
                        {direction === "INCREASE" ? (
                          <TextField
                            label="Unit cost"
                            type="number"
                            value={unitCost}
                            onChange={(event) =>
                              setUnitCost(event.target.value)
                            }
                            fullWidth
                          />
                        ) : null}
                        <Button
                          variant="contained"
                          onClick={() =>
                            runMovement("stock-adjustment-create", () =>
                              adjustStock(
                                {
                                  ...movementInput(),
                                  direction,
                                  unitCost:
                                    direction === "INCREASE"
                                      ? unitCost
                                      : undefined,
                                },
                                operationOptions(),
                              ),
                            )
                          }
                          disabled={
                            !quantity || (direction === "INCREASE" && !unitCost)
                          }
                        >
                          Apply adjustment
                        </Button>
                      </Stack>
                    </AccordionDetails>
                  </Accordion>
                </Stack>
              </CardContent>
            </Card>
          </Grid>
          <Grid size={{ xs: 12, lg: 7 }}>
            <Card>
              <CardContent>
                <Typography variant="h3">FIFO balance</Typography>
                <Typography color="text.secondary" sx={{ mt: 0.5 }}>
                  Oldest available layers are consumed first.
                </Typography>
                {balance ? (
                  <>
                    <Typography variant="h1" sx={{ mt: 3 }}>
                      {balance.quantity.toLocaleString()} units
                    </Typography>
                    <Box sx={{ overflowX: "auto", mt: 3 }}>
                      <Table>
                        <TableHead>
                          <TableRow>
                            <TableCell>Layer</TableCell>
                            <TableCell>Received</TableCell>
                            <TableCell align="right">Remaining</TableCell>
                            <TableCell align="right">Unit cost</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {balance.layers.map((layer) => (
                            <TableRow key={layer.id}>
                              <TableCell
                                sx={{ fontFamily: "var(--font-geist-mono)" }}
                              >
                                {layer.id}
                              </TableCell>
                              <TableCell>
                                {new Date(
                                  layer.receivedAt,
                                ).toLocaleDateString()}
                              </TableCell>
                              <TableCell align="right">
                                {layer.quantityRemaining.toLocaleString()}
                              </TableCell>
                              <TableCell align="right">
                                {layer.unitCost.toLocaleString()}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </Box>
                  </>
                ) : (
                  <Typography color="text.secondary" sx={{ mt: 4 }}>
                    Load a stock item and location to inspect FIFO layers.
                  </Typography>
                )}
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </Stack>
    </AppShell>
  );
}
