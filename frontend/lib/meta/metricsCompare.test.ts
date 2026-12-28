import { describe, expect, it } from "vitest";
import { primaryResultsCount, resultLabelForObjective } from "@/lib/meta/metricsCompare";

describe("primaryResultsCount", () => {
  const agg = { clicks: 99, purchases: 0, messages: 0, leads: 0 };

  it("no usa clics como compras en campañas de ventas", () => {
    expect(primaryResultsCount(agg, "OUTCOME_SALES")).toBe(0);
    expect(primaryResultsCount(agg, "CONVERSIONS")).toBe(0);
  });

  it("no usa clics como fallback cuando el objetivo es ambiguo", () => {
    expect(primaryResultsCount(agg, undefined)).toBe(0);
    expect(primaryResultsCount(agg, "UNKNOWN")).toBe(0);
  });

  it("reporta compras reales cuando existen", () => {
    expect(
      primaryResultsCount({ clicks: 99, purchases: 3, messages: 4, leads: 2 }, "OUTCOME_SALES"),
    ).toBe(3);
  });

  it("usa mensajes en campañas de Tráfico -> IG en lugar de clics", () => {
    expect(
      primaryResultsCount(
        { clicks: 54, linkClicks: 40, purchases: 0, messages: 9, leads: 0 },
        "OUTCOME_TRAFFIC",
        "Campaña de Tráfico->IG",
      ),
    ).toBe(9);
    expect(resultLabelForObjective("OUTCOME_TRAFFIC", "Campaña de Tráfico->IG")).toBe("Mensajes");
  });

  it("usa clics en campañas de tráfico puro sin destino de mensajes", () => {
    expect(primaryResultsCount(agg, "OUTCOME_TRAFFIC", "Tráfico al blog")).toBe(99);
    expect(
      primaryResultsCount(
        { clicks: 99, linkClicks: 42, purchases: 0, messages: 0, leads: 0 },
        "OUTCOME_TRAFFIC",
        "Tráfico al blog",
      ),
    ).toBe(42);
  });
});