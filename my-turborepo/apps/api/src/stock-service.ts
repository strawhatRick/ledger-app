import { transact, type Database } from "./transaction";
import { consumeStockFIFO } from "@ledger/engine";
import { Prisma } from "@prisma/client";
import {
  postAccountingEntries,
  stockConsumptionPostings,
} from "./accounting-posting-service";

export type CreateStockItemInput = {
  tenantId: string;
  sku: string;
  name: string;
  unitOfMeasure: string;
};

export type CreateStockLocationInput = {
  projectId: string;
  name: string;
};

export type ReceiveStockInput = {
  tenantId: string;
  projectId: string;
  stockItemId: string;
  locationId: string;
  consignmentId?: string | null;
  receivedAt: Date;
  quantity: string;
  unitCost: string;
  reference?: string | null;
};

export type ConsumeStockInput = {
  projectId: string;
  stockItemId: string;
  locationId: string;
  occurredAt: Date;
  quantity: string;
  approvedBy: string;
  reference?: string | null;
};

export type TransferStockInput = ConsumeStockInput & {
  destinationLocationId: string;
};

export type AdjustStockInput = ConsumeStockInput & {
  direction: "INCREASE" | "DECREASE";
  unitCost?: string;
};

function toNumber(value: Prisma.Decimal): number {
  return Number(value.toString());
}

function decimal(value: string | number): Prisma.Decimal {
  return new Prisma.Decimal(value);
}

export async function createStockItem(
  prisma: Database,
  input: CreateStockItemInput,
) {
  return prisma.stockItem.create({ data: input });
}

export async function createStockLocation(
  prisma: Database,
  input: CreateStockLocationInput,
) {
  return prisma.stockLocation.create({ data: input });
}

export async function receiveStock(prisma: Database, input: ReceiveStockInput) {
  return transact(prisma, async (tx) => {
    const [item, location] = await Promise.all([
      tx.stockItem.findFirst({
        where: { id: input.stockItemId, tenantId: input.tenantId },
      }),
      tx.stockLocation.findFirst({
        where: { id: input.locationId, projectId: input.projectId },
      }),
    ]);
    if (!item) throw new Error(`Stock item not found: ${input.stockItemId}`);
    if (!location)
      throw new Error(`Stock location not found: ${input.locationId}`);

    if (input.consignmentId) {
      const consignment = await tx.vendorConsignment.findFirst({
        where: {
          id: input.consignmentId,
          tenantId: input.tenantId,
          projectId: input.projectId,
        },
      });
      if (!consignment) {
        throw new Error(`Vendor consignment not found: ${input.consignmentId}`);
      }
    }

    const quantity = decimal(input.quantity);
    const unitCost = decimal(input.unitCost);
    const totalCost = decimal(
      (Number(input.quantity) * Number(input.unitCost)).toFixed(2),
    );
    const layer = await tx.stockReceiptLayer.create({
      data: {
        stockItemId: item.id,
        locationId: location.id,
        consignmentId: input.consignmentId ?? undefined,
        receivedAt: input.receivedAt,
        quantityReceived: quantity,
        quantityRemaining: quantity,
        unitCost,
      },
    });
    const movement = await tx.stockMovement.create({
      data: {
        projectId: input.projectId,
        stockItemId: item.id,
        locationId: location.id,
        type: "RECEIPT",
        quantity,
        totalCost,
        occurredAt: input.receivedAt,
        reference: input.reference ?? undefined,
      },
    });
    await tx.stockMovementAllocation.create({
      data: {
        movementId: movement.id,
        layerId: layer.id,
        quantity,
        unitCost,
      },
    });
    return { layer, movement };
  });
}

export async function consumeStock(prisma: Database, input: ConsumeStockInput) {
  return transact(prisma, async (tx) => {
    const [item, location] = await Promise.all([
      tx.stockItem.findUnique({ where: { id: input.stockItemId } }),
      tx.stockLocation.findFirst({
        where: { id: input.locationId, projectId: input.projectId },
      }),
    ]);
    if (!item) throw new Error(`Stock item not found: ${input.stockItemId}`);
    if (!location)
      throw new Error(`Stock location not found: ${input.locationId}`);
    if (!input.approvedBy.trim()) throw new Error("approvedBy is required");

    const layers = await tx.stockReceiptLayer.findMany({
      where: {
        stockItemId: item.id,
        locationId: location.id,
        quantityRemaining: { gt: 0 },
      },
      orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
    });
    const allocation = consumeStockFIFO({
      quantity: input.quantity,
      layers: layers.map((layer) => ({
        id: layer.id,
        receivedAt: layer.receivedAt,
        quantityRemaining: layer.quantityRemaining.toString(),
        unitCost: layer.unitCost.toString(),
      })),
    });
    const movement = await tx.stockMovement.create({
      data: {
        projectId: input.projectId,
        stockItemId: item.id,
        locationId: location.id,
        type: "CONSUMPTION",
        quantity: decimal(allocation.quantity),
        totalCost: decimal(allocation.totalCost),
        occurredAt: input.occurredAt,
        approvedBy: input.approvedBy,
        reference: input.reference ?? undefined,
      },
    });

    for (const itemAllocation of allocation.allocations) {
      const layer = layers.find(
        (candidate) => candidate.id === itemAllocation.layerId,
      );
      if (!layer)
        throw new Error(`Stock layer not found: ${itemAllocation.layerId}`);
      const remaining =
        Number(layer.quantityRemaining) - itemAllocation.quantity;
      await tx.stockReceiptLayer.update({
        where: { id: layer.id },
        data: { quantityRemaining: decimal(Math.max(0, remaining).toFixed(3)) },
      });
      await tx.stockMovementAllocation.create({
        data: {
          movementId: movement.id,
          layerId: layer.id,
          quantity: decimal(itemAllocation.quantity),
          unitCost: decimal(itemAllocation.unitCost),
        },
      });
    }

    await postAccountingEntries(
      tx,
      stockConsumptionPostings({
        tenantId: item.tenantId,
        projectId: input.projectId,
        movementId: movement.id,
        totalCost: allocation.totalCost,
      }),
    );

    return { movement, allocations: allocation.allocations };
  });
}

async function consumeFromLocation(
  tx: Prisma.TransactionClient,
  input: ConsumeStockInput,
  type: "RETURN" | "WASTAGE" | "ADJUSTMENT" | "TRANSFER",
) {
  const location = await tx.stockLocation.findFirst({
    where: { id: input.locationId, projectId: input.projectId },
  });
  if (!location)
    throw new Error(`Stock location not found: ${input.locationId}`);
  if (!input.approvedBy.trim()) throw new Error("approvedBy is required");

  const layers = await tx.stockReceiptLayer.findMany({
    where: {
      stockItemId: input.stockItemId,
      locationId: location.id,
      quantityRemaining: { gt: 0 },
    },
    orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
  });
  const allocation = consumeStockFIFO({
    quantity: input.quantity,
    layers: layers.map((layer) => ({
      id: layer.id,
      receivedAt: layer.receivedAt,
      quantityRemaining: layer.quantityRemaining.toString(),
      unitCost: layer.unitCost.toString(),
    })),
  });
  const movement = await tx.stockMovement.create({
    data: {
      projectId: input.projectId,
      stockItemId: input.stockItemId,
      locationId: location.id,
      type,
      quantity: decimal(allocation.quantity),
      totalCost: decimal(allocation.totalCost),
      occurredAt: input.occurredAt,
      approvedBy: input.approvedBy,
      reference: input.reference ?? undefined,
    },
  });

  for (const itemAllocation of allocation.allocations) {
    const layer = layers.find(
      (candidate) => candidate.id === itemAllocation.layerId,
    );
    if (!layer)
      throw new Error(`Stock layer not found: ${itemAllocation.layerId}`);
    const remaining = Number(layer.quantityRemaining) - itemAllocation.quantity;
    await tx.stockReceiptLayer.update({
      where: { id: layer.id },
      data: { quantityRemaining: decimal(Math.max(0, remaining).toFixed(3)) },
    });
    await tx.stockMovementAllocation.create({
      data: {
        movementId: movement.id,
        layerId: layer.id,
        quantity: decimal(itemAllocation.quantity),
        unitCost: decimal(itemAllocation.unitCost),
      },
    });
  }

  return { movement, allocations: allocation.allocations };
}

export async function transferStock(
  prisma: Database,
  input: TransferStockInput,
) {
  if (input.locationId === input.destinationLocationId) {
    throw new Error("Transfer source and destination must be different");
  }
  return transact(prisma, async (tx) => {
    const destination = await tx.stockLocation.findFirst({
      where: { id: input.destinationLocationId, projectId: input.projectId },
    });
    if (!destination) {
      throw new Error(
        `Stock location not found: ${input.destinationLocationId}`,
      );
    }
    const source = await consumeFromLocation(tx, input, "TRANSFER");
    const destinationAllocations = [];
    const destinationMovement = await tx.stockMovement.create({
      data: {
        projectId: input.projectId,
        stockItemId: input.stockItemId,
        locationId: destination.id,
        type: "TRANSFER",
        quantity: decimal(input.quantity),
        totalCost: source.movement.totalCost,
        occurredAt: input.occurredAt,
        approvedBy: input.approvedBy,
        reference: input.reference ?? undefined,
      },
    });
    for (const item of source.allocations) {
      const layer = await tx.stockReceiptLayer.create({
        data: {
          stockItemId: input.stockItemId,
          locationId: destination.id,
          receivedAt: input.occurredAt,
          quantityReceived: decimal(item.quantity),
          quantityRemaining: decimal(item.quantity),
          unitCost: decimal(item.unitCost),
        },
      });
      await tx.stockMovementAllocation.create({
        data: {
          movementId: destinationMovement.id,
          layerId: layer.id,
          quantity: decimal(item.quantity),
          unitCost: decimal(item.unitCost),
        },
      });
      destinationAllocations.push({
        layerId: layer.id,
        quantity: item.quantity,
      });
    }
    return { source, destinationMovement, destinationAllocations };
  });
}

export async function returnStock(prisma: Database, input: ConsumeStockInput) {
  return transact(prisma, (tx) => consumeFromLocation(tx, input, "RETURN"));
}

export async function wasteStock(prisma: Database, input: ConsumeStockInput) {
  return transact(prisma, (tx) => consumeFromLocation(tx, input, "WASTAGE"));
}

export async function adjustStock(prisma: Database, input: AdjustStockInput) {
  return transact(prisma, async (tx) => {
    if (input.direction === "DECREASE") {
      return consumeFromLocation(tx, input, "ADJUSTMENT");
    }
    if (!input.unitCost)
      throw new Error("unitCost is required for an increase adjustment");
    const location = await tx.stockLocation.findFirst({
      where: { id: input.locationId, projectId: input.projectId },
    });
    if (!location)
      throw new Error(`Stock location not found: ${input.locationId}`);
    if (!input.approvedBy.trim()) throw new Error("approvedBy is required");
    const layer = await tx.stockReceiptLayer.create({
      data: {
        stockItemId: input.stockItemId,
        locationId: location.id,
        receivedAt: input.occurredAt,
        quantityReceived: decimal(input.quantity),
        quantityRemaining: decimal(input.quantity),
        unitCost: decimal(input.unitCost),
      },
    });
    const totalCost = decimal(
      (Number(input.quantity) * Number(input.unitCost)).toFixed(2),
    );
    const movement = await tx.stockMovement.create({
      data: {
        projectId: input.projectId,
        stockItemId: input.stockItemId,
        locationId: location.id,
        type: "ADJUSTMENT",
        quantity: decimal(input.quantity),
        totalCost,
        occurredAt: input.occurredAt,
        approvedBy: input.approvedBy,
        reference: input.reference ?? undefined,
      },
    });
    await tx.stockMovementAllocation.create({
      data: {
        movementId: movement.id,
        layerId: layer.id,
        quantity: decimal(input.quantity),
        unitCost: decimal(input.unitCost),
      },
    });
    return { movement, layer };
  });
}

export async function getStockBalance(
  prisma: Database,
  projectId: string,
  stockItemId: string,
  locationId: string,
) {
  const layers = await prisma.stockReceiptLayer.findMany({
    where: {
      stockItemId,
      locationId,
      location: { projectId },
    },
    orderBy: [{ receivedAt: "asc" }, { id: "asc" }],
  });
  const quantity = layers.reduce(
    (sum, layer) => sum + toNumber(layer.quantityRemaining),
    0,
  );
  return {
    projectId,
    stockItemId,
    locationId,
    quantity: Number(quantity.toFixed(3)),
    layers: layers.map((layer) => ({
      id: layer.id,
      receivedAt: layer.receivedAt,
      quantityRemaining: toNumber(layer.quantityRemaining),
      unitCost: toNumber(layer.unitCost),
    })),
  };
}
