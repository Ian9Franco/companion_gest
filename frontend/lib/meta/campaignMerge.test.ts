import { describe, expect, it } from "vitest";
import type { ClientCampaign, ClientDossier } from "@/lib/types";
import {
  buildTreesFromFlat,
  mergeMetaStructureIntoDossier,
  type BuiltMetaTree,
  type MergeContext,
} from "@/lib/meta/campaignMerge";
import { computeMetaStructureChanges } from "@/lib/meta/syncChanges";
import { healMetaCampaigns } from "@/lib/meta/mergeHeal";
import { namesMatchExact, normalizeMetaName } from "@/lib/meta/mergeMatch";

const emptyCtx = (): MergeContext => ({
  currency: "ARS",
  since: "2026-12-08",
  until: "2026-12-14",
  adInsights: new Map(),
});

function countAds(campaigns: ClientCampaign[]): number {
  return campaigns.reduce(
    (n, c) => n + (c.adSets ?? []).reduce((m, as) => m + (as.ads?.length ?? 0), 0),
    0,
  );
}

function stripVolatile(d: ClientDossier): ClientDossier {
  return {
    ...d,
    metaCampaignsLastSyncedAt: undefined,
    activeCampaigns: d.activeCampaigns.map((c) => ({
      ...c,
      metaSevenDaySpend: undefined,
      metaSevenDayPurchases: undefined,
      metaSevenDayMessages: undefined,
      metaSevenDayLeads: undefined,
      metaSevenDayRoas: undefined,
    })),
  };
}

describe("normalizeMetaName", () => {
  it("strips ellipsis and normalizes whitespace", () => {
    expect(normalizeMetaName("Hay regalos que te gustan…")).toBe("hay regalos que te gustan");
    expect(namesMatchExact("Hay regalos que te gustan…", "Hay regalos que te gustan. Y otros.")).toBe(
      false,
    );
  });
});

describe("mergeMetaStructureIntoDossier", () => {
  const manualDossier = (): ClientDossier => ({
    contacts: [],
    locations: [],
    responseProtocol: "",
    brief: "",
    communicationStrategy: "",
    activePromos: "",
    marketingBudget: "",
    budgetChangelog: [],
    adsTracking: [],
    webChangelog: [],
    customTabs: [],
    activeCampaigns: [
      {
        id: "cmp_ed7076d5",
        name: "PRINCIPAL Ventas",
        channel: "Meta Ads",
        monthlyBudget: "$100",
        status: "activa",
        notes: "nota campaña A",
        adSets: [
          {
            id: "adset_ec08e455",
            name: "Conjunto Principal",
            status: "activo",
            ads: [
              { id: "ad_a1", name: "Ad uno", format: "Video", primaryText: "", headline: "", cta: "", url: "", utmParams: "utm=1", status: "activo" },
              { id: "ad_a2", name: "Ad dos", format: "Video", primaryText: "", headline: "", cta: "", url: "", utmParams: "", status: "activo" },
              { id: "ad_gift", name: "Hay regalos que te gustan…", format: "Video", primaryText: "", headline: "", cta: "", url: "", utmParams: "", status: "activo" },
            ],
          },
        ],
      },
      {
        id: "cmp_19fa53ce",
        name: "Tráfico -> IG",
        channel: "Meta Ads",
        monthlyBudget: "",
        status: "activa",
        adSets: [
          {
            id: "adset_1ebb27c3",
            name: "IG Tráfico",
            status: "activo",
            ads: [
              { id: "ad_b1", name: "Reel IG", format: "Video", primaryText: "", headline: "", cta: "", url: "", utmParams: "", status: "activo" },
            ],
          },
        ],
      },
    ],
    audiences: [
      { id: "aud_1", name: "Amplio", type: "amplio", locations: "", ageRange: "", genders: "", interests: "", exclusions: "", placements: "", advantagePlus: false, notes: "nota 1" },
      { id: "aud_2", name: "Custom", type: "custom", locations: "", ageRange: "", genders: "", interests: "", exclusions: "", placements: "", advantagePlus: false, notes: "nota 2" },
    ],
  });

  const metaTrees = (): BuiltMetaTree[] =>
    buildTreesFromFlat(
      [
        { id: "120001", name: "PRINCIPAL Ventas", effective_status: "ACTIVE", objective: "OUTCOME_SALES" },
        { id: "120002", name: "Tráfico -> IG", effective_status: "ACTIVE", objective: "LINK_CLICKS" },
      ],
      [
        { id: "230001", name: "Conjunto Principal", campaign_id: "120001", effective_status: "ACTIVE" },
        { id: "230002", name: "IG Tráfico", campaign_id: "120002", effective_status: "ACTIVE" },
      ],
      [
        { id: "340001", name: "Ad uno", adset_id: "230001", effective_status: "ACTIVE" },
        { id: "340002", name: "Ad dos", adset_id: "230001", effective_status: "ACTIVE" },
        {
          id: "340003",
          name: "Hay regalos que te gustan. Y otros que te emocionan.",
          adset_id: "230001",
          effective_status: "ACTIVE",
        },
        { id: "340010", name: "Reel IG", adset_id: "230002", effective_status: "ACTIVE" },
      ],
    );

  it("first sync matches by name without duplicating manual ad sets", () => {
    const out = mergeMetaStructureIntoDossier(manualDossier(), metaTrees(), emptyCtx());
    const meta = out.activeCampaigns.filter((c) => c.channel === "Meta Ads");
    expect(meta).toHaveLength(2);
    expect(meta[0].adSets).toHaveLength(1);
    expect(meta[1].adSets).toHaveLength(1);
    expect(meta[0].adSets![0].id).toBe("adset_ec08e455");
    expect(meta[0].externalId).toBe("120001");
    expect(countAds(meta)).toBe(4);
    expect(meta[0].notes).toBe("nota campaña A");
    expect(out.audiences?.filter((a) => a.notes?.trim()).length).toBe(2);
  });

  it("second sync with no Meta changes is idempotent", () => {
    const once = mergeMetaStructureIntoDossier(manualDossier(), metaTrees(), emptyCtx());
    const twice = mergeMetaStructureIntoDossier(once, metaTrees(), emptyCtx());
    expect(stripVolatile(twice)).toEqual(stripVolatile(once));
    expect(computeMetaStructureChanges(once, twice)).toEqual([]);
  });

  it("collapses duplicated dossier from buggy merge back to 2/2/7 with ellipsis ad merged", () => {
    const duped: ClientDossier = {
      ...manualDossier(),
      activeCampaigns: [
        {
          id: "cmp_ed7076d5",
          name: "PRINCIPAL Ventas",
          channel: "Meta Ads",
          monthlyBudget: "$100",
          status: "activa",
          externalId: "120001",
          metaSynced: true,
          adSets: [
            {
              id: "adset_ec08e455",
              name: "Conjunto Principal",
              status: "activo",
              externalId: "230001",
              metaSynced: true,
              ads: [
                { id: "ad_a1", name: "Ad uno", format: "Video", primaryText: "", headline: "", cta: "", url: "", utmParams: "utm=1", status: "activo", externalId: "340001", metaSynced: true },
                { id: "ad_a2", name: "Ad dos", format: "Video", primaryText: "", headline: "", cta: "", url: "", utmParams: "", status: "activo", externalId: "340002", metaSynced: true },
                { id: "ad_gift", name: "Hay regalos que te gustan. Y otros que te emocionan.", format: "Video", primaryText: "", headline: "", cta: "", url: "", utmParams: "", status: "activo", externalId: "340003", metaSynced: true },
                { id: "ad_a1", name: "Ad uno", format: "Video", primaryText: "", headline: "", cta: "", url: "", utmParams: "utm=1", status: "activo" },
                { id: "ad_a2", name: "Ad dos", format: "Video", primaryText: "", headline: "", cta: "", url: "", utmParams: "", status: "activo" },
                { id: "ad_old_gift", name: "Hay regalos que te gustan…", format: "Video", primaryText: "", headline: "", cta: "", url: "", utmParams: "", status: "activo" },
              ],
            },
            {
              id: "adset_ec08e455",
              name: "Conjunto Principal",
              status: "activo",
              ads: [
                { id: "ad_a1", name: "Ad uno", format: "Video", primaryText: "", headline: "", cta: "", url: "", utmParams: "", status: "activo" },
              ],
            },
          ],
        },
        {
          id: "cmp_19fa53ce",
          name: "Tráfico -> IG",
          channel: "Meta Ads",
          monthlyBudget: "",
          status: "activa",
          externalId: "120002",
          metaSynced: true,
          adSets: [
            {
              id: "adset_1ebb27c3",
              name: "IG Tráfico",
              status: "activo",
              externalId: "230002",
              metaSynced: true,
              ads: [
                { id: "ad_b1", name: "Reel IG", format: "Video", primaryText: "", headline: "", cta: "", url: "", utmParams: "", status: "activo", externalId: "340010", metaSynced: true },
                { id: "ad_b1", name: "Reel IG", format: "Video", primaryText: "", headline: "", cta: "", url: "", utmParams: "", status: "activo" },
              ],
            },
            {
              id: "adset_1ebb27c3",
              name: "IG Tráfico",
              status: "activo",
              ads: [],
            },
          ],
        },
      ],
    };

    const healedOnly = healMetaCampaigns(duped.activeCampaigns);
    const out = mergeMetaStructureIntoDossier(
      { ...duped, activeCampaigns: healedOnly },
      metaTrees(),
      emptyCtx(),
    );
    const meta = out.activeCampaigns.filter((c) => c.channel === "Meta Ads");
    expect(meta).toHaveLength(2);
    expect(meta[0].adSets).toHaveLength(1);
    expect(meta[1].adSets).toHaveLength(1);
    expect(countAds(meta)).toBe(4);
    expect(meta[0].adSets![0].ads.some((a) => a.externalId === "340003")).toBe(true);
    expect(
      meta[0].adSets![0].ads.filter((a) => a.name.toLowerCase().includes("hay regalos")).length,
    ).toBe(1);
  });
});