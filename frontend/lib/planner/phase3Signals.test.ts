import { describe, expect, it } from "vitest";
import {
  buildClientCampaignManagerHref,
  computeBoostSuggestion,
  evaluateAdEndDateAlert,
} from "@/lib/planner/phase3Signals";
import type { ClientCampaign, TaskItem } from "@/lib/types";

function makeTask(overrides: Partial<TaskItem> = {}): TaskItem {
  return {
    id: "t1",
    clientId: "client-123",
    itemType: "publication",
    title: "Anuncio Promo",
    description: "",
    status: "completada",
    publicationStatus: "publicada",
    priority: "media",
    category: "Meta Ads",
    contentType: "Anuncio",
    platforms: [],
    platformStatuses: {},
    notes: "",
    internalNotes: "",
    planYear: 2026,
    planMonth: 11,
    planDay: 20,
    dayIndex: 0,
    durationDays: 1,
    startTime: "10:00",
    endTime: "11:00",
    dueDate: "2026-12-20",
    assigneeIds: [],
    createdBy: "u1",
    subtasks: [],
    tags: [],
    ...overrides,
  };
}

const campaigns: ClientCampaign[] = [
  {
    id: "c1",
    externalId: "meta-camp-1",
    name: "Tráfico IG",
    channel: "Meta Ads",
    monthlyBudget: "$ 200.000",
    status: "activa",
    adSets: [
      {
        id: "as1",
        externalId: "meta-as-1",
        name: "Frío",
        status: "activo",
        ads: [
          {
            id: "a1",
            externalId: "meta-ad-1",
            name: "Ad 1",
            format: "Video",
            primaryText: "",
            headline: "",
            cta: "",
            url: "",
            utmParams: "",
            status: "activo",
            metaEffectiveStatus: "ACTIVE",
          },
          {
            id: "a2",
            externalId: "meta-ad-2",
            name: "Ad 2",
            format: "Imagen",
            primaryText: "",
            headline: "",
            cta: "",
            url: "",
            utmParams: "",
            status: "pausado",
            metaEffectiveStatus: "PAUSED",
          },
        ],
      },
    ],
  },
];

describe("Phase 3 planner signals & Campaign Manager links", () => {
  it("builds Campaign Manager URL with optional deep-link params", () => {
    expect(buildClientCampaignManagerHref("client-123")).toBe(
      "/clients/client-123?tab=marketing",
    );
    expect(
      buildClientCampaignManagerHref("client-123", {
        entityName: "Tráfico IG",
        entityLevel: "campaña",
      }),
    ).toBe("/clients/client-123?tab=marketing&metaEntityName=Tr%C3%A1fico+IG&metaEntityLevel=campa%C3%B1a");
  });

  it("flags expired ads that remain ACTIVE in Meta and ads expiring within 48h", () => {
    const stillActive = evaluateAdEndDateAlert(
      makeTask({
        adPlan: { platforms: { META_ADS: "publicado" }, endDate: "2026-12-29" },
        verification: { status: "verified", source: "meta_ads", matchedExternalId: "meta-ad-1" },
      }),
      campaigns,
      "2026-12-31",
    );
    expect(stillActive?.kind).toBe("expired_still_active");
    expect(stillActive?.label).toContain("Sigue activo");

    const pausedExpired = evaluateAdEndDateAlert(
      makeTask({
        adPlan: { platforms: { META_ADS: "publicado" }, endDate: "2026-12-29" },
        verification: { status: "verified", source: "meta_ads", matchedExternalId: "meta-ad-2" },
      }),
      campaigns,
      "2026-12-31",
    );
    expect(pausedExpired?.kind).toBe("expired");

    const soon = evaluateAdEndDateAlert(
      makeTask({
        adPlan: { platforms: { META_ADS: "publicado" }, endDate: "2027-01-01" },
      }),
      campaigns,
      "2026-12-31",
    );
    expect(soon?.kind).toBe("expiring_soon");
    expect(soon?.label).toBe("Vence mañana");
  });

  it("suggests promoting verified organic posts exceeding 1.3x median engagement", () => {
    const posts = [
      { id: "p1", like_count: 10, comments_count: 0 },
      { id: "p2", like_count: 12, comments_count: 1 },
      { id: "p3", like_count: 40, comments_count: 5, shares_count: 2 },
    ];
    const organicTask = makeTask({
      contentType: "Reel",
      platforms: ["IG"],
      verification: { status: "verified", source: "instagram_feed", matchedExternalId: "p3" },
    });
    const boost = computeBoostSuggestion(organicTask, posts);
    expect(boost).not.toBeNull();
    expect(boost!.ratio).toBeGreaterThanOrEqual(1.3);
    expect(boost!.label).toContain("Pautar");

    // Below threshold returns null
    const lowTask = makeTask({
      contentType: "Reel",
      platforms: ["IG"],
      verification: { status: "verified", source: "instagram_feed", matchedExternalId: "p1" },
    });
    expect(computeBoostSuggestion(lowTask, posts)).toBeNull();
  });
});
