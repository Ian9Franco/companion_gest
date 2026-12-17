import { describe, expect, it } from "vitest";
import { aggregateInsightRows, type MetaEntityInsightRow } from "./structureGraph";

describe("aggregateInsightRows ROAS", () => {
  it("divides attributed purchase value by total spend across zero-sale days", () => {
    const rows: MetaEntityInsightRow[] = [
      {
        date_start: "2026-12-08",
        date_stop: "2026-12-08",
        spend: "100",
        purchase_roas: [{ action_type: "omni_purchase", value: "2" }],
      },
      {
        date_start: "2026-12-09",
        date_stop: "2026-12-09",
        spend: "50",
        purchase_roas: [],
        actions: [],
      },
    ];

    const agg = aggregateInsightRows(rows);
    expect(agg.spend).toBe(150);
    expect(agg.roas).toBeCloseTo(200 / 150, 5);
  });
});