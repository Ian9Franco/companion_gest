import { describe, expect, it } from "vitest";
import {
  buildMetricsComparison,
  monthToDateWindow,
  pctDelta,
  previousMonthString,
  resolveDateWindows,
} from "./periodComparison";
import { normalizeSkillSlug } from "./userSkills";

describe("periodComparison", () => {
  it("resolves calendar months and previous month cleanly", () => {
    expect(monthToDateWindow("2026-12")).toEqual({
      from: "2026-12-01",
      to: "2026-12-31",
      days: 31,
      label: "2026-12",
    });
    expect(monthToDateWindow("2024-02")?.to).toBe("2024-02-29");
    expect(previousMonthString("2026-01")).toBe("2025-12");
  });

  it("resolves month vs previous month and explicit custom comparisons", () => {
    const mom = resolveDateWindows({ month: "2026-12", comparePrevious: true });
    expect(mom.primary.from).toBe("2026-12-01");
    expect(mom.compare?.from).toBe("2026-11-01");
    expect(mom.compare?.to).toBe("2026-11-30");

    const custom = resolveDateWindows({
      fromDate: "2026-12-01",
      toDate: "2026-12-10",
      compareFromDate: "2026-11-01",
      compareToDate: "2026-11-10",
    });
    expect(custom.primary.days).toBe(10);
    expect(custom.compare?.from).toBe("2026-11-01");
    expect(custom.compare?.to).toBe("2026-11-10");
  });

  it("computes real percentage deltas safely", () => {
    expect(pctDelta(100, 125)).toBe(25);
    expect(pctDelta(0, 50)).toBeNull();

    const cmp = buildMetricsComparison(
      {
        spend: 120000,
        impressions: 50000,
        reach: 20000,
        clicks: 1000,
        ctrPct: 2,
        cpc: 120,
        cpm: 2400,
        avgFrequency: 2.5,
        results: 30,
        metaPurchases: 12,
        metaPurchaseValue: 480000,
        metaReportedRoas: 4,
      },
      {
        spend: 100000,
        impressions: 40000,
        reach: 18000,
        clicks: 800,
        ctrPct: 2,
        cpc: 125,
        cpm: 2500,
        avgFrequency: 2,
        results: 20,
        metaPurchases: 10,
        metaPurchaseValue: 400000,
        metaReportedRoas: 4,
      },
    );
    expect(cmp.spendPct).toBe(20);
    expect(cmp.metaPurchasesPct).toBe(20);
    expect(cmp.cpcPct).toBe(-4);
  });

  it("normalizes personal skill slugs cleanly", () => {
    expect(normalizeSkillSlug("Mi Auditoría Damilán!")).toBe("mi-auditoria-damilan");
  });
});
