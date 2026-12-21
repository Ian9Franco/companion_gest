import { describe, expect, it } from "vitest";
import { buildDailyKpiDeltas, diffsOnDate, newestKpiDate, sumDailyKpiValues, type ClientDailyKpiDiff } from "./dailyKpiDiff";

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

  it("el total usa solo la fecha más reciente", () => {
    const base = {
      clientId: "a",
      currentDate: "2026-12-21",
      previousDate: "2026-12-20",
      currency: "ARS",
      current: { purchases: 1, messages: 0, clicks: 0, impressions: 0, reach: 0, spend: 0 },
      previous: { purchases: 0, messages: 0, clicks: 0, impressions: 0, reach: 0, spend: 0 },
      deltas: [],
      previousMissing: false,
    } satisfies ClientDailyKpiDiff;
    const diffs = [
      { ...base, clientId: "fresh", currentDate: "2026-12-21" },
      { ...base, clientId: "stale", currentDate: "2026-12-17", previousDate: "2026-12-16" },
    ];
    expect(newestKpiDate(diffs)).toBe("2026-12-21");
    expect(diffsOnDate(diffs, "2026-12-21").map((item) => item.clientId)).toEqual(["fresh"]);
  });
});
