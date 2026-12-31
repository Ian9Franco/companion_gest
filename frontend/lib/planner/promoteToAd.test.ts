import { describe, expect, it } from "vitest";
import {
  buildPromotedAdTaskInput,
  objectivePriorityScore,
  rankMetaCampaignsForPromote,
  resolveDurationPresetDate,
} from "@/lib/planner/promoteToAd";
import type { ClientCampaign, TaskItem } from "@/lib/types";

const sampleTask: TaskItem = {
  id: "post-1",
  clientId: "client-1",
  itemType: "publication",
  title: "Reel Lanzamiento Verano",
  description: "Mostrar colección nueva",
  status: "completada",
  publicationStatus: "publicada",
  priority: "alta",
  category: "Redes",
  contentType: "Reel",
  platforms: ["IG"],
  platformStatuses: { IG: "publicado" },
  notes: "Copy aprobado",
  internalNotes: "Archivo final en Drive",
  planYear: 2026,
  planMonth: 11,
  planDay: 28,
  dayIndex: 0,
  durationDays: 1,
  startTime: "11:00",
  endTime: "12:00",
  dueDate: "2026-12-28",
  assigneeIds: ["m1"],
  createdBy: "u1",
  subtasks: [],
  tags: [],
  driveRefs: ["space:item"],
  localPaths: ["D:\\Cliente\\reel.mp4"],
};

const sampleCampaigns: ClientCampaign[] = [
  {
    id: "c-sales",
    externalId: "meta-sales",
    name: "Ventas Catálogo",
    channel: "Meta Ads",
    monthlyBudget: "$ 500.000",
    dailyBudget: "$ 20.000",
    status: "activa",
    objective: "Ventas / Conversiones",
    adSets: [],
  },
  {
    id: "c-traffic",
    externalId: "meta-traffic",
    name: "Tráfico IG Perfil",
    channel: "Meta Ads",
    monthlyBudget: "$ 200.000",
    dailyBudget: "$ 10.000",
    status: "activa",
    objective: "Tráfico",
    endDate: "2027-01-15",
    adSets: [
      {
        id: "as-paused",
        externalId: "meta-as-paused",
        name: "Público Viejo",
        status: "pausado",
        ads: [],
      },
      {
        id: "as-cold",
        externalId: "meta-as-cold",
        name: "Público Frío CABA",
        status: "activo",
        dailyBudget: "$ 8.000",
        audienceLabel: "21-45 años · Incl: CABA · Excl: Neuquén",
        ads: [
          {
            id: "a1",
            name: "Ad 1",
            format: "Video",
            primaryText: "",
            headline: "",
            cta: "",
            url: "",
            utmParams: "",
            status: "activo",
          },
          {
            id: "a2",
            name: "Ad 2",
            format: "Imagen",
            primaryText: "",
            headline: "",
            cta: "",
            url: "",
            utmParams: "",
            status: "pausado",
          },
        ],
      },
    ],
  },
  {
    id: "c-engagement",
    externalId: "meta-eng",
    name: "Interacción Reels",
    channel: "Meta Ads",
    monthlyBudget: "$ 150.000",
    status: "activa",
    objective: "Interacción",
    adSets: [],
  },
  {
    id: "c-paused",
    externalId: "meta-paused",
    name: "Tráfico Pausada",
    channel: "Meta Ads",
    monthlyBudget: "$ 100.000",
    status: "pausada",
    objective: "Tráfico",
    adSets: [],
  },
  {
    id: "c-google",
    name: "Search Brand",
    channel: "Google Ads",
    monthlyBudget: "$ 100.000",
    status: "activa",
    objective: "Tráfico",
    adSets: [],
  },
];

describe("planner promoteToAd helpers", () => {
  it("ranks Meta Ads campaigns prioritizing active Traffic and Engagement objectives", () => {
    expect(objectivePriorityScore("Tráfico")).toBeGreaterThan(objectivePriorityScore("Interacción"));
    expect(objectivePriorityScore("Interacción")).toBeGreaterThan(objectivePriorityScore("Ventas / Conversiones"));

    const active = rankMetaCampaignsForPromote(sampleCampaigns);
    expect(active.map((c) => c.id)).toEqual(["meta-traffic", "meta-eng", "meta-sales"]);
    expect(active[0]?.adSets).toHaveLength(1);
    expect(active[0]?.adSets[0]?.activeAdsCount).toBe(1);

    const withPaused = rankMetaCampaignsForPromote(sampleCampaigns, { includePaused: true });
    expect(withPaused.map((c) => c.id)).toEqual([
      "meta-traffic",
      "meta-eng",
      "meta-sales",
      "meta-paused",
    ]);
  });

  it("builds a promoted Anuncio task inheriting campaign, adSet, files and bidirectional link", () => {
    const [traffic] = rankMetaCampaignsForPromote(sampleCampaigns);
    const adSet = traffic!.adSets[0]!;

    const created = buildPromotedAdTaskInput({
      sourceTask: sampleTask,
      campaign: traffic!,
      adSet,
      startDayOffset: 1,
      endTime: "23:59",
      createdBy: "u1",
    });

    expect(created.contentType).toBe("Reel");
    expect(created.itemType).toBe("publication");
    expect(created.title).toBe("[Pauta] Reel Lanzamiento Verano");
    expect(created.platforms).toEqual([]);
    expect(created.planDay).toBe(29);
    expect(created.dueDate).toBe("2026-12-29");
    expect(created.driveRefs).toEqual(["space:item"]);
    expect(created.localPaths).toEqual(["D:\\Cliente\\reel.mp4"]);
    expect(created.adPlan).toEqual({
      isAd: true,
      platforms: { META_ADS: "pendiente" },
      campaignId: "meta-traffic",
      campaignName: "Tráfico IG Perfil",
      adSetId: "meta-as-cold",
      adSetName: "Público Frío CABA",
      objective: "Tráfico",
      budget: "$ 8.000",
      audience: "21-45 años · Incl: CABA · Excl: Neuquén",
      endDate: "2027-01-15",
      endTime: "23:59",
      sourceTaskId: "post-1",
    });
  });

  it("resolves quick duration presets across month/year boundaries", () => {
    expect(resolveDurationPresetDate(sampleTask, 0, "7d")).toBe("2027-01-04");
    expect(resolveDurationPresetDate(sampleTask, 0, "14d")).toBe("2027-01-11");
    expect(resolveDurationPresetDate(sampleTask, 0, "end_of_month")).toBe("2026-12-31");
    expect(resolveDurationPresetDate(sampleTask, 0, "continuous")).toBe("");
    expect(resolveDurationPresetDate(sampleTask, 0, "campaign_end", "2027-01-15T23:59:00Z")).toBe(
      "2027-01-15",
    );
  });
});
