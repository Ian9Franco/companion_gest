import { describe, expect, it } from "vitest";
import {
  campaignHasDeliveryOrActionIssue,
  filterMetaCampaignsForView,
  isMetaCampaignCompleted,
} from "./campaignDeliveryFilters";
import type { ClientCampaign } from "@/lib/types";

function metaCamp(partial: Partial<ClientCampaign> & { id: string; name: string }): ClientCampaign {
  return {
    channel: "Meta Ads",
    monthlyBudget: "",
    status: "activa",
    metaSynced: true,
    adSets: [],
    ...partial,
  };
}

describe("isMetaCampaignCompleted", () => {
  it("detects COMPLETED effective status", () => {
    const camp = metaCamp({
      id: "c1",
      name: "Old",
      metaEffectiveStatus: "COMPLETED",
    });
    expect(isMetaCampaignCompleted(camp)).toBe(true);
  });

  it("detects past end date", () => {
    const camp = metaCamp({
      id: "c2",
      name: "Ended",
      endDate: "2020-01-01",
    });
    expect(isMetaCampaignCompleted(camp, new Date("2026-01-01"))).toBe(true);
  });
});

describe("campaignHasDeliveryOrActionIssue", () => {
  it("flags disapproved ads", () => {
    const camp = metaCamp({
      id: "c3",
      name: "Issues",
      adSets: [
        {
          id: "as1",
          name: "Set",
          status: "activo",
          ads: [
            {
              id: "a1",
              name: "Ad",
              format: "Imagen",
              primaryText: "",
              headline: "",
              cta: "",
              url: "",
              utmParams: "",
              status: "borrador",
              metaSynced: true,
              metaEffectiveStatus: "DISAPPROVED",
            },
          ],
        },
      ],
    });
    expect(campaignHasDeliveryOrActionIssue(camp)).toBe(true);
  });
});

describe("filterMetaCampaignsForView", () => {
  const campaigns = [
    metaCamp({ id: "ok", name: "Running", metaEffectiveStatus: "ACTIVE" }),
    metaCamp({ id: "done", name: "Done", metaEffectiveStatus: "COMPLETED" }),
    metaCamp({
      id: "err",
      name: "Err",
      adSets: [
        {
          id: "as",
          name: "S",
          status: "activo",
          ads: [
            {
              id: "a",
              name: "A",
              format: "Imagen",
              primaryText: "",
              headline: "",
              cta: "",
              url: "",
              utmParams: "",
              status: "borrador",
              metaSynced: true,
              metaEffectiveStatus: "WITH_ISSUES",
            },
          ],
        },
      ],
    }),
  ];

  it("hides completed by default", () => {
    const out = filterMetaCampaignsForView(campaigns, { hideCompleted: true, onlyIssues: false });
    expect(out.map((c) => c.id)).toEqual(["ok", "err"]);
  });

  it("only issues mode", () => {
    const out = filterMetaCampaignsForView(campaigns, { hideCompleted: true, onlyIssues: true });
    expect(out.map((c) => c.id)).toEqual(["err"]);
  });
});