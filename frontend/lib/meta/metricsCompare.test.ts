import { describe, expect, it } from "vitest";
import { primaryResultsCount } from "@/lib/meta/metricsCompare";

describe("primaryResultsCount", () => {
  const agg = { clicks: 99, purchases: 0, messages: 0, leads: 0 };

  it("no usa clics como compras en campañas de ventas", () => {
    expect(primaryResultsCount(agg, "OUTCOME_SALES")).toBe(0);
    expect(primaryResultsCount(agg, "CONVERSIONS")).toBe(0);
  });

  it("reporta compras reales cuando existen", () => {
    expect(
      primaryResultsCount({ clicks: 99, purchases: 3, messages: 0, leads: 0 }, "OUTCOME_SALES"),
    ).toBe(3);
  });

  it("usa clics en campañas de tráfico", () => {
    expect(primaryResultsCount(agg, "OUTCOME_TRAFFIC")).toBe(99);
  });
});