import { describe, expect, it } from "vitest";
import { computeHalfWindowTrend } from "./intelligenceHandlers";

describe("mcp intelligenceHandlers helpers", () => {
  it("returns null when fewer than 4 days are available", () => {
    expect(
      computeHalfWindowTrend([
        { metric_date: "2026-12-28", spend: 100, impressions: 1000, clicks: 20, frequency: 2 },
        { metric_date: "2026-12-29", spend: 100, impressions: 1000, clicks: 20, frequency: 2 },
      ]),
    ).toBeNull();
  });

  it("flags creative fatigue when frequency >= 3.2 and CTR drops >= 15%", () => {
    const trend = computeHalfWindowTrend([
      { metric_date: "2026-12-20", spend: 100, impressions: 1000, clicks: 30, frequency: 1.8 },
      { metric_date: "2026-12-21", spend: 100, impressions: 1000, clicks: 30, frequency: 2.0 },
      { metric_date: "2026-12-22", spend: 120, impressions: 1000, clicks: 18, frequency: 3.4 },
      { metric_date: "2026-12-23", spend: 120, impressions: 1000, clicks: 18, frequency: 3.6 },
    ]);

    expect(trend).not.toBeNull();
    expect(trend?.fatigueFlag).toBe(true);
    expect(trend?.deltas.ctrPct).toBe(-40);
    expect(trend?.secondHalf.avgFrequency).toBe(3.5);
  });

  it("does not flag fatigue when frequency stays healthy", () => {
    const trend = computeHalfWindowTrend([
      { metric_date: "2026-12-20", spend: 100, impressions: 1000, clicks: 30, frequency: 1.5 },
      { metric_date: "2026-12-21", spend: 100, impressions: 1000, clicks: 30, frequency: 1.6 },
      { metric_date: "2026-12-22", spend: 100, impressions: 1000, clicks: 20, frequency: 2.0 },
      { metric_date: "2026-12-23", spend: 100, impressions: 1000, clicks: 20, frequency: 2.1 },
    ]);

    expect(trend?.fatigueFlag).toBe(false);
  });
});
