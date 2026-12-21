import { describe, expect, it } from "vitest";
import { buildDailyKpiDeltas, sumDailyKpiValues } from "./dailyKpiDiff";

describe("daily KPI diff", () => {
  it("resta el día anterior y suma clientes", () => {
    const current = {
      purchases: 5,
      messages: 12,
      clicks: 80,
      impressions: 1000,
      reach: 700,
      spend: 40,
    };
    const previous = {
      purchases: 2,
      messages: 15,
      clicks: 50,
      impressions: 900,
      reach: 700,
      spend: 30,
    };
    const deltas = buildDailyKpiDeltas(current, previous);
    expect(deltas.find((item) => item.key === "purchases")?.delta).toBe(3);
    expect(deltas.find((item) => item.key === "messages")?.delta).toBe(-3);

    const total = sumDailyKpiValues([current, previous]);
    expect(total.purchases).toBe(7);
    expect(total.clicks).toBe(130);
  });
});
