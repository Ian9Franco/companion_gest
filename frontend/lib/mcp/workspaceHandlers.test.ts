import { describe, expect, it } from "vitest";
import { aggregateTopProducts } from "./workspaceHandlers";

describe("mcp workspaceHandlers helpers", () => {
  it("aggregates top-selling products accurately across orders", () => {
    const orders = [
      {
        line_items: [
          { name: "Remera Negra", quantity: 2, price: 15000 },
          { name: "Gorra Logo", quantity: 1, price: 10000 },
        ],
      },
      {
        line_items: [
          { name: "remera negra", quantity: 1, price: 15000 },
          { product_name: "Buzo Oversize", quantity: 1, price: 40000 },
        ],
      },
    ];

    const top = aggregateTopProducts(orders, 10);
    expect(top[0]).toEqual({
      name: "Remera Negra",
      units: 3,
      revenue: 45000,
      ordersCount: 2,
    });
    expect(top[1]?.name).toBe("Buzo Oversize");
    expect(top[2]?.name).toBe("Gorra Logo");
  });
});
