import test from "node:test";
import assert from "node:assert/strict";
import { consumeStockFIFO } from "./stock";

test("stock consumption consumes oldest receipt layers first", () => {
  const result = consumeStockFIFO({
    quantity: 12,
    layers: [
      {
        id: "later",
        receivedAt: "2026-04-02",
        quantityRemaining: 10,
        unitCost: 12,
      },
      {
        id: "earlier",
        receivedAt: "2026-04-01",
        quantityRemaining: 10,
        unitCost: 10,
      },
    ],
  });

  assert.deepEqual(result.allocations, [
    { layerId: "earlier", quantity: 10, unitCost: 10, totalCost: 100 },
    { layerId: "later", quantity: 2, unitCost: 12, totalCost: 24 },
  ]);
  assert.equal(result.totalCost, 124);
});

test("stock consumption supports fractional quantities", () => {
  const result = consumeStockFIFO({
    quantity: "1.250",
    layers: [
      {
        id: "layer",
        receivedAt: "2026-04-01",
        quantityRemaining: "2.000",
        unitCost: "80.00",
      },
    ],
  });

  assert.equal(result.quantity, 1.25);
  assert.equal(result.totalCost, 100);
});

test("stock consumption rejects insufficient quantity", () => {
  assert.throws(
    () =>
      consumeStockFIFO({
        quantity: 11,
        layers: [
          {
            id: "layer",
            receivedAt: "2026-04-01",
            quantityRemaining: 10,
            unitCost: 10,
          },
        ],
      }),
    /insufficient stock/i,
  );
});
