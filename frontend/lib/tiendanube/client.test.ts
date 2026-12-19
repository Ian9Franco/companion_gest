import { describe, expect, it } from "vitest";
import {
  aggregatePaidOrdersByDay,
  normalizeTiendanubeOrder,
} from "./client";

describe("tiendanube client", () => {
  it("normalizes raw Tiendanube order JSON into internal DTO", () => {
    const raw = {
      id: 987654,
      number: 1288,
      payment_status: "paid",
      created_at: "2026-12-19T15:30:00-0300",
      subtotal: "45000.00",
      shipping_cost_customer: "5500.50",
      total: "50500.50",
      currency: "ARS",
      products: [
        { id: 1, name: "Buzo Monumental", quantity: 1, price: "45000.00" },
      ],
    };

    const dto = normalizeTiendanubeOrder(raw);
    expect(dto).not.toBeNull();
    expect(dto?.externalOrderId).toBe("987654");
    expect(dto?.orderNumber).toBe("#1288");
    expect(dto?.dayArt).toBe("2026-12-19");
    expect(dto?.subtotal).toBe(45000);
    expect(dto?.shipping).toBe(5500.5);
    expect(dto?.total).toBe(50500.5);
    expect(dto?.currency).toBe("ARS");
    expect(dto?.lineItems).toEqual([
      { id: "1", name: "Buzo Monumental", quantity: 1, price: 45000 },
    ]);
  });

  it("returns null when raw order misses id", () => {
    expect(normalizeTiendanubeOrder({ number: 123 })).toBeNull();
  });

  it("aggregates paid orders by ART day and ignores unpaid orders", () => {
    const paid1 = normalizeTiendanubeOrder({
      id: "1",
      number: 1001,
      payment_status: "paid",
      created_at: "2026-12-19T23:30:00-0300",
      subtotal: "10000",
      shipping_cost_customer: "2000",
      currency: "ARS",
    })!;
    const paid2 = normalizeTiendanubeOrder({
      id: "2",
      number: 1002,
      payment_status: "paid",
      created_at: "2026-12-19T12:00:00-0300",
      subtotal: "15000.25",
      shipping_cost_customer: "0",
      currency: "ARS",
    })!;
    const pending = normalizeTiendanubeOrder({
      id: "3",
      number: 1003,
      payment_status: "pending",
      created_at: "2026-12-19T14:00:00-0300",
      subtotal: "99999",
      shipping_cost_customer: "1000",
      currency: "ARS",
    })!;
    const prevDay = normalizeTiendanubeOrder({
      id: "4",
      number: 1000,
      payment_status: "paid",
      created_at: "2026-12-18T10:00:00-0300",
      subtotal: "8000",
      shipping_cost_customer: "1500",
      currency: "ARS",
    })!;

    const daily = aggregatePaidOrdersByDay([paid1, paid2, pending, prevDay]);
    expect(daily).toEqual([
      {
        day: "2026-12-19",
        ordersCount: 2,
        grossSales: 25000.25,
        shippingTotal: 2000,
        currency: "ARS",
      },
      {
        day: "2026-12-18",
        ordersCount: 1,
        grossSales: 8000,
        shippingTotal: 1500,
        currency: "ARS",
      },
    ]);
  });
});
