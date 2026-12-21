import { describe, expect, it } from "vitest";
import { buildClientPeriodDiffs, buildDailyKpiDeltas, diffsOnDate, newestKpiDate, sumDailyKpiValues, type ClientDailyKpiDiff } from "./dailyKpiDiff";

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

  it("suma 7 días del dossier contra los 7 anteriores", () => {
    const rows = [
      row("c1", "2026-12-21", 4, 10),
      row("c1", "2026-12-20", 1, 5),
      row("c1", "2026-12-15", 2, 1),
      row("c1", "2026-12-14", 3, 20),
      row("c1", "2026-12-10", 9, 1),
    ];
    const [diff] = buildClientPeriodDiffs(rows, "week");
    expect(diff.current.purchases).toBe(7);
    expect(diff.previous.purchases).toBe(12);
    expect(diff.deltas.find((item) => item.key === "purchases")?.delta).toBe(-5);
    expect(diff.current.spend).toBe(16);
    expect(diff.previous.spend).toBe(21);
    expect(diff.previousMissing).toBe(false);
    expect(diff.currentDate).toBe("2026-12-21");
  });

  it("suma el mes de la última fila y no rellena el mes anterior con cero", () => {
    const rows = [
      row("fresh", "2026-12-21", 2, 8),
      row("fresh", "2026-12-02", 3, 2),
      row("fresh", "2026-11-30", 1, 4),
      row("stale", "2026-11-18", 6, 1),
    ];
    const diffs = buildClientPeriodDiffs(rows, "month");
    const fresh = diffs.find((item) => item.clientId === "fresh");
    const stale = diffs.find((item) => item.clientId === "stale");
    expect(fresh?.current.purchases).toBe(5);
    expect(fresh?.previous.purchases).toBe(1);
    expect(fresh?.currentDate).toBe("2026-12-01");
    expect(fresh?.previousMissing).toBe(false);
    expect(stale?.currentDate).toBe("2026-11-01");
    expect(stale?.previousMissing).toBe(true);
    expect(stale?.previous.purchases).toBe(0);
    expect(newestKpiDate(diffs)).toBe("2026-12-01");
    expect(diffsOnDate(diffs, "2026-12-01").map((item) => item.clientId)).toEqual(["fresh"]);
  });
});

function row(clientId: string, date: string, purchases: number, spend: number) {
  return {
    client_id: clientId,
    metric_date: date,
    spend,
    currency: "ARS",
    impressions: 0,
    reach: 0,
    clicks: 0,
    conversions: purchases,
    actions: null,
  };
}
