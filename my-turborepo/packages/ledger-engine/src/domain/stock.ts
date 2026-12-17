export type StockLayerInput = {
  id: string;
  receivedAt: string | Date;
  quantityRemaining: string | number;
  unitCost: string | number;
};

export type StockConsumptionInput = {
  quantity: string | number;
  layers: StockLayerInput[];
};

export type StockLayerAllocation = {
  layerId: string;
  quantity: number;
  unitCost: number;
  totalCost: number;
};

export type StockConsumptionResult = {
  allocations: StockLayerAllocation[];
  quantity: number;
  totalCost: number;
};

function toMilliUnits(value: string | number): number {
  const text = String(value).trim();
  if (!/^\d+(\.\d{1,3})?$/.test(text)) {
    throw new Error(`Invalid non-negative quantity: ${value}`);
  }
  const [whole, fraction = ""] = text.split(".");
  return Number(whole) * 1000 + Number(fraction.padEnd(3, "0"));
}

function toCents(value: string | number): number {
  const text = String(value).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) {
    throw new Error(`Invalid non-negative unit cost: ${value}`);
  }
  const [whole, fraction = ""] = text.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

function quantityFromMilliUnits(value: number): number {
  return Number((value / 1000).toFixed(3));
}

function moneyFromCents(value: number): number {
  return Number((value / 100).toFixed(2));
}

export function consumeStockFIFO(
  input: StockConsumptionInput,
): StockConsumptionResult {
  const requestedMilliUnits = toMilliUnits(input.quantity);
  if (requestedMilliUnits <= 0) {
    throw new Error("Stock consumption quantity must be greater than zero");
  }

  const layers = [...input.layers].sort((left, right) => {
    const receivedDifference =
      new Date(left.receivedAt).getTime() - new Date(right.receivedAt).getTime();
    return receivedDifference || left.id.localeCompare(right.id);
  });
  const availableMilliUnits = layers.reduce(
    (sum, layer) => sum + toMilliUnits(layer.quantityRemaining),
    0,
  );
  if (availableMilliUnits < requestedMilliUnits) {
    throw new Error("Insufficient stock available for this consumption");
  }

  let remainingMilliUnits = requestedMilliUnits;
  let totalCostCents = 0;
  const allocations: StockLayerAllocation[] = [];

  for (const layer of layers) {
    if (remainingMilliUnits === 0) break;
    const layerQuantity = toMilliUnits(layer.quantityRemaining);
    if (layerQuantity === 0) continue;

    const allocatedMilliUnits = Math.min(remainingMilliUnits, layerQuantity);
    const unitCostCents = toCents(layer.unitCost);
    const allocationCostCents = Math.round(
      (allocatedMilliUnits * unitCostCents) / 1000,
    );
    allocations.push({
      layerId: layer.id,
      quantity: quantityFromMilliUnits(allocatedMilliUnits),
      unitCost: moneyFromCents(unitCostCents),
      totalCost: moneyFromCents(allocationCostCents),
    });
    totalCostCents += allocationCostCents;
    remainingMilliUnits -= allocatedMilliUnits;
  }

  return {
    allocations,
    quantity: quantityFromMilliUnits(requestedMilliUnits),
    totalCost: moneyFromCents(totalCostCents),
  };
}
