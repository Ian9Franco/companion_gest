import { describe, expect, it } from "vitest";
import {
  AD_CONTENT_TYPES,
  ORGANIC_CONTENT_TYPES,
  adStageLabel,
  isAdEntry,
  parseAdPlan,
  patchAdPlanFields,
  patchAdPlatformStatus,
  summarizeAdPlan,
  summarizeAdPlatformStatus,
  switchEntryModePatch,
} from "@/lib/planner/adEntry";
import {
  decodeWorkflow,
  encodeWorkflow,
  publicationPatch,
  publishing,
} from "@/lib/taskWorkflow";
import type { TaskItem } from "@/lib/types";

function makeTask(overrides: Partial<TaskItem> = {}): TaskItem {
  return {
    id: "t1",
    clientId: "c1",
    itemType: "publication",
    title: "Anuncio Mayoristas",
    description: "",
    status: "a_planificar",
    priority: "media",
    category: "Meta Ads",
    contentType: "Anuncio",
    platforms: [],
    platformStatuses: {},
    notes: "",
    internalNotes: "",
    planYear: 2026,
    planMonth: 11,
    planDay: 24,
    dayIndex: 3,
    durationDays: 1,
    startTime: "10:00",
    endTime: "11:00",
    dueDate: "2026-12-24",
    assigneeIds: [],
    createdBy: "u1",
    subtasks: [],
    tags: [],
    ...overrides,
  };
}

describe("planner adEntry helpers", () => {
  it("distinguishes Anuncio entries from organic publications and adapts stage labels", () => {
    expect(isAdEntry(makeTask({ contentType: "Anuncio" }))).toBe(true);
    expect(isAdEntry(makeTask({ contentType: "Reel" }))).toBe(false);
    expect(isAdEntry(makeTask({ contentType: "Reel", adPlan: { isAd: true } }))).toBe(true);
    expect(ORGANIC_CONTENT_TYPES).not.toContain("Anuncio");
    expect(AD_CONTENT_TYPES).toContain("Anuncio");
    expect(AD_CONTENT_TYPES).toContain("Reel");

    const toAd = switchEntryModePatch(makeTask({ contentType: "Reel" }), "ad");
    expect(toAd.contentType).toBe("Reel");
    expect(toAd.adPlan?.isAd).toBe(true);
    expect(toAd.adPlan?.platforms).toEqual({ META_ADS: "pendiente" });

    const toOrganic = switchEntryModePatch(
      makeTask({ contentType: "Anuncio", adPlan: { isAd: true } }),
      "organic",
    );
    expect(toOrganic.contentType).toBe("Otro");
    expect(toOrganic.adPlan?.isAd).toBeUndefined();
    expect(adStageLabel("publicada", true, publishing.publicada.label)).toBe("En pauta");
    expect(adStageLabel("pendiente", true, publishing.pendiente.label)).toBe("A cargar");
    expect(adStageLabel("publicada", false, publishing.publicada.label)).toBe("Publicada");
  });

  it("cycles ad platform statuses independently from organic social networks", () => {
    let task = makeTask();
    task = { ...task, ...patchAdPlatformStatus(task, "META_ADS") };
    expect(task.adPlan?.platforms).toEqual({ META_ADS: "pendiente" });
    expect(task.platforms).toEqual([]);
    expect(task.publicationStatus).toBe("pendiente");

    task = { ...task, ...patchAdPlatformStatus(task, "META_ADS") };
    expect(task.adPlan?.platforms).toEqual({ META_ADS: "programado" });
    expect(task.publicationStatus).toBe("programada");

    task = { ...task, ...patchAdPlatformStatus(task, "META_ADS") };
    expect(task.adPlan?.platforms).toEqual({ META_ADS: "publicado" });
    expect(task.publicationStatus).toBe("publicada");

    // Second ad platform in pendiente yields "parcial"
    task = { ...task, ...patchAdPlatformStatus(task, "GOOGLE_ADS") };
    expect(summarizeAdPlatformStatus(task.adPlan?.platforms)).toBe("parcial");

    // Removing platform keeps META_ADS intact
    task = { ...task, ...patchAdPlatformStatus(task, "GOOGLE_ADS", true) };
    expect(task.adPlan?.platforms).toEqual({ META_ADS: "publicado" });
  });

  it("persists adPlan fields inside _workflow JSONB via encodeWorkflow/decodeWorkflow", () => {
    let task = makeTask();
    task = { ...task, ...patchAdPlatformStatus(task, "META_ADS") };
    task = {
      ...task,
      ...patchAdPlanFields(task, {
        budget: "$ 15.000/día",
        endDate: "2027-01-10",
        objective: "Mensajes (WhatsApp / IG)",
        audience: "21-65 años · CABA y GBA",
      }),
    };
    task = { ...task, ...publicationPatch(task, "publicada") };
    expect(task.adPlan?.platforms).toEqual({ META_ADS: "publicado" });
    expect(summarizeAdPlan(task)).toBe(
      "$ 15.000/día · Hasta 10/01 · Mensajes (WhatsApp / IG) · 21-65 años · CABA y GBA",
    );

    const encoded = encodeWorkflow(task);
    const decoded = decodeWorkflow(encoded);
    expect(decoded.adPlan).toEqual({
      platforms: { META_ADS: "publicado" },
      budget: "$ 15.000/día",
      endDate: "2027-01-10",
      objective: "Mensajes (WhatsApp / IG)",
      audience: "21-65 años · CABA y GBA",
    });
    expect(decoded.publicationStatus).toBe("publicada");
    expect(parseAdPlan({ platforms: { INVALID: "publicado" }, endDate: "bad", endTime: "9:00" })).toBeUndefined();

    const rich = parseAdPlan({
      platforms: { META_ADS: "pendiente" },
      endDate: "2027-01-15",
      endTime: "23:59",
      campaignId: "camp-1",
      campaignName: "Tráfico IG",
      adSetId: "set-1",
      adSetName: "Frío CABA",
      sourceTaskId: "post-1",
    });
    expect(rich).toEqual({
      platforms: { META_ADS: "pendiente" },
      endDate: "2027-01-15",
      endTime: "23:59",
      campaignId: "camp-1",
      campaignName: "Tráfico IG",
      adSetId: "set-1",
      adSetName: "Frío CABA",
      sourceTaskId: "post-1",
    });
    expect(summarizeAdPlan({ adPlan: rich })).toBe("Tráfico IG › Frío CABA · Hasta 15/01 23:59");
  });
});
