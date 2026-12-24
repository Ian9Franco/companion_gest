import { describe, expect, it } from "vitest";
import { computeWebMetaRoas } from "./webMetaRoas";
import type { ClientCampaign } from "@/lib/types";

function makeCampaign(
  id: string,
  objective: string,
  adExternalId: string,
  adSpendStr?: string,
): ClientCampaign {
  return {
    id,
    name: `Camp ${id}`,
    channel: "Meta Ads",
    objective,
    monthlyBudget: "",
    status: "activa",
    metaSynced: true,
    adSets: [
      {
        id: `as-${id}`,
        name: "Set",
        status: "activo",
        ads: [
          {
            id: `ad-${id}`,
            externalId: adExternalId,
            name: "Ad",
            format: "Imagen",
            primaryText: "",
            headline: "",
            cta: "",
            url: "",
            utmParams: "",
            status: "activo",
            results: adSpendStr ? { period: "7d", spend: adSpendStr } : undefined,
          },
        ],
      },
    ],
  };
}

describe("computeWebMetaRoas", () => {
  it("computes real blended ROAS excluding shipping by default", () => {
    const out = computeWebMetaRoas({
      webDaily: [
        { day: "2026-12-20", ordersCount: 4, grossSales: 200000, shippingTotal: 20000 },
        { day: "2026-12-21", ordersCount: 6, grossSales: 300000, shippingTotal: 30000 },
      ],
      metaDaily: [
        {
          metric_date: "2026-12-20",
          spend: 50000,
          roas: 2.5,
          purchase_value: null,
          purchases: 3,
          clicks: 120,
        },
        {
          metric_date: "2026-12-21",
          spend: 50000,
          roas: null,
          purchase_value: 200000,
          purchases: 4,
          clicks: 180,
        },
      ],
    });

    expect(out.hasMetaData).toBe(true);
    expect(out.revenueExcludesShipping).toBe(true);
    expect(out.webRevenueGross).toBe(500000);
    expect(out.webShippingTotal).toBe(50000);
    expect(out.webRevenue).toBe(450000);
    expect(out.webOrders).toBe(10);
    expect(out.metaSpend).toBe(100000);
    expect(out.realRoas).toBeCloseTo(4.5);
    expect(out.metaReportedRoas).toBeCloseTo(3.25);
    expect(out.realCpa).toBe(10000);
    expect(out.adSpendSharePct).toBeCloseTo((100000 / 450000) * 100);
    expect(out.netAfterAds).toBe(350000);
  });

  it("includes shipping when excludeShipping is false", () => {
    const out = computeWebMetaRoas({
      webDaily: [{ day: "2026-12-20", ordersCount: 5, grossSales: 500000, shippingTotal: 50000 }],
      metaDaily: [
        {
          metric_date: "2026-12-20",
          spend: 100000,
          roas: null,
          purchase_value: null,
          purchases: 0,
          clicks: 50,
        },
      ],
      excludeShipping: false,
    });

    expect(out.revenueExcludesShipping).toBe(false);
    expect(out.webRevenue).toBe(500000);
    expect(out.realRoas).toBeCloseTo(5.0);
  });

  it("computes range objective breakdown and sales-only ROAS for mixed campaigns", () => {
    const campaigns = [
      makeCampaign("c1", "Ventas / Conversiones", "ext-sales"),
      makeCampaign("c2", "Tráfico", "ext-traffic"),
    ];
    const out = computeWebMetaRoas({
      webDaily: [{ day: "2026-12-20", ordersCount: 10, grossSales: 600000, shippingTotal: 0 }],
      metaDaily: [
        {
          metric_date: "2026-12-20",
          spend: 100000,
          roas: null,
          purchase_value: null,
          purchases: 5,
          clicks: 200,
        },
      ],
      campaigns,
      entitySpendRows: [
        { entity_id: "ext-sales", metric_date: "2026-12-20", spend: 60000 },
        { entity_id: "ext-traffic", metric_date: "2026-12-20", spend: 40000 },
      ],
    });

    expect(out.spendByObjectivePeriod).toBe("range");
    expect(out.spendByObjectiveTotal).toBe(100000);
    expect(out.realRoas).toBeCloseTo(6.0);
    expect(out.salesOnlySpend).toBe(60000);
    expect(out.salesOnlyRoas).toBeCloseTo(10.0);
    expect(out.spendByObjective.map((r) => [r.objective, r.sharePct])).toEqual([
      ["Ventas / Conversiones", 60],
      ["Tráfico", 40],
    ]);
  });

  it("tags objective breakdown as 7d_snapshot when falling back to ad.results.spend", () => {
    const campaigns = [
      makeCampaign("c1", "Ventas / Conversiones", "ext-sales", "$ 26.070"),
      makeCampaign("c2", "Tráfico", "ext-traffic", "$ 19.676"),
    ];
    const out = computeWebMetaRoas({
      webDaily: [{ day: "2026-12-20", ordersCount: 5, grossSales: 500000, shippingTotal: 0 }],
      metaDaily: [
        {
          metric_date: "2026-12-20",
          spend: 96469,
          roas: null,
          purchase_value: null,
          purchases: 2,
          clicks: 100,
        },
      ],
      campaigns,
    });

    expect(out.spendByObjectivePeriod).toBe("7d_snapshot");
    expect(out.spendByObjectiveTotal).toBe(45746);
    expect(out.salesOnlyRoas).toBeNull();
  });

  it("handles zero spend and zero orders cleanly", () => {
    const out = computeWebMetaRoas({
      webDaily: [{ day: "2026-12-20", ordersCount: 0, grossSales: 0, shippingTotal: 0 }],
      metaDaily: [],
    });

    expect(out.hasMetaData).toBe(false);
    expect(out.realRoas).toBeNull();
    expect(out.realCpa).toBeNull();
    expect(out.adSpendSharePct).toBeNull();
    expect(out.netAfterAds).toBe(0);
  });
});
