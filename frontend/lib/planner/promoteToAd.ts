import type { ClientAdSet, ClientCampaign, TaskItem } from "@/lib/types";
import {
  AD_CONTENT_TYPES,
  computeDurationEndDate,
  type AdDurationPreset,
} from "@/lib/planner/adEntry";

export interface PromoteAdSetOption {
  id: string;
  externalId?: string;
  name: string;
  status: "activo" | "pausado";
  dailyBudget?: string;
  audienceLabel?: string;
  activeAdsCount: number;
}

export interface PromoteCampaignOption {
  id: string;
  externalId?: string;
  name: string;
  status: "activa" | "pausada";
  objective: string;
  priorityScore: number;
  dailyBudget?: string;
  monthlyBudget?: string;
  endDate?: string;
  adSets: PromoteAdSetOption[];
}

export interface LastPromoteSelection {
  campaignId: string;
  adSetId?: string;
}

function normalize(text?: string): string {
  return (text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Prioriza objetivos típicos para impulsar publicaciones orgánicas:
 * Tráfico e Interacción primero, luego Mensajes, Ventas, Leads y Reconocimiento.
 */
export function objectivePriorityScore(objective?: string, campaignName?: string): number {
  const obj = normalize(objective);
  const name = normalize(campaignName);
  const hay = `${obj} ${name}`;

  if (obj.includes("trafico") || obj.includes("traffic") || obj.includes("link_click")) return 100;
  if (obj.includes("interaccion") || obj.includes("engagement")) return 90;
  if (obj.includes("mensaje") || obj.includes("message") || obj.includes("whatsapp")) return 70;
  if (obj.includes("venta") || obj.includes("conversion") || obj.includes("sale")) return 60;
  if (obj.includes("lead") || obj.includes("potencial")) return 50;
  if (obj.includes("reconocimiento") || obj.includes("awareness") || obj.includes("reach")) return 30;

  if (hay.includes("trafico") || hay.includes("traffic")) return 95;
  if (hay.includes("interaccion") || hay.includes("engagement")) return 85;
  return 10;
}

function mapAdSetOption(adSet: ClientAdSet): PromoteAdSetOption {
  const activeAdsCount = (adSet.ads ?? []).filter(
    (ad) => !ad.metaAbsent && ad.status === "activo",
  ).length;
  return {
    id: adSet.externalId || adSet.id,
    externalId: adSet.externalId,
    name: adSet.name,
    status: adSet.status,
    dailyBudget: adSet.dailyBudget,
    audienceLabel: adSet.audienceLabel,
    activeAdsCount,
  };
}

export function rankMetaCampaignsForPromote(
  campaigns?: ClientCampaign[],
  options: { includePaused?: boolean } = {},
): PromoteCampaignOption[] {
  const includePaused = Boolean(options.includePaused);
  return (campaigns ?? [])
    .filter((c) => c.channel === "Meta Ads" && !c.metaAbsent)
    .filter((c) => includePaused || c.status === "activa")
    .map((c) => {
      const adSets = (c.adSets ?? [])
        .filter((s) => !s.metaAbsent)
        .filter((s) => includePaused || s.status === "activo")
        .map(mapAdSetOption)
        .sort((a, b) => {
          if (a.status !== b.status) return a.status === "activo" ? -1 : 1;
          return a.name.localeCompare(b.name, "es");
        });
      return {
        id: c.externalId || c.id,
        externalId: c.externalId,
        name: c.name,
        status: c.status,
        objective: c.objective || "Meta Ads",
        priorityScore: objectivePriorityScore(c.objective, c.name),
        dailyBudget: c.dailyBudget,
        monthlyBudget: c.monthlyBudget,
        endDate: c.endDate,
        adSets,
      };
    })
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === "activa" ? -1 : 1;
      if (a.priorityScore !== b.priorityScore) return b.priorityScore - a.priorityScore;
      return a.name.localeCompare(b.name, "es");
    });
}

function storageKey(flavorId: string, clientId: string): string {
  return `companion:promote-last:${flavorId}:${clientId}`;
}

export function readLastPromoteSelection(
  flavorId?: string | null,
  clientId?: string | null,
): LastPromoteSelection | null {
  if (typeof window === "undefined" || !flavorId || !clientId) return null;
  try {
    const raw = window.localStorage.getItem(storageKey(flavorId, clientId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastPromoteSelection>;
    if (typeof parsed?.campaignId !== "string" || !parsed.campaignId.trim()) return null;
    return {
      campaignId: parsed.campaignId.trim(),
      ...(typeof parsed.adSetId === "string" && parsed.adSetId.trim()
        ? { adSetId: parsed.adSetId.trim() }
        : {}),
    };
  } catch {
    return null;
  }
}

export function writeLastPromoteSelection(
  flavorId: string | null | undefined,
  clientId: string | null | undefined,
  selection: LastPromoteSelection,
): void {
  if (typeof window === "undefined" || !flavorId || !clientId) return;
  try {
    window.localStorage.setItem(storageKey(flavorId, clientId), JSON.stringify(selection));
  } catch {
    /* ignore storage quota errors */
  }
}

export interface BuildPromotedAdParams {
  sourceTask: TaskItem;
  campaign: PromoteCampaignOption | null;
  adSet: PromoteAdSetOption | null;
  startDayOffset?: 0 | 1;
  endDate?: string;
  endTime?: string;
  createdBy: string;
}

export function buildPromotedAdTaskInput({
  sourceTask,
  campaign,
  adSet,
  startDayOffset = 0,
  endDate,
  endTime,
  createdBy,
}: BuildPromotedAdParams): Omit<TaskItem, "id"> {
  const start = new Date(
    Date.UTC(sourceTask.planYear, sourceTask.planMonth, sourceTask.planDay + startDayOffset),
  );
  const planYear = start.getUTCFullYear();
  const planMonth = start.getUTCMonth();
  const planDay = start.getUTCDate();
  const jsDay = start.getUTCDay();
  const dueDate = `${planYear}-${String(planMonth + 1).padStart(2, "0")}-${String(planDay).padStart(2, "0")}`;

  const cleanTitle = sourceTask.title?.trim() || "Publicación";
  const resolvedEndDate =
    endDate !== undefined
      ? endDate.trim()
      : campaign?.endDate?.trim() || computeDurationEndDate(planYear, planMonth, planDay, "continuous");
  const cleanEndTime = (endTime ?? "").trim();

  const inheritedBudget =
    adSet?.dailyBudget?.trim() ||
    campaign?.dailyBudget?.trim() ||
    campaign?.monthlyBudget?.trim() ||
    undefined;

  return {
    clientId: sourceTask.clientId,
    itemType: "publication",
    title: cleanTitle.startsWith("[Pauta]") ? cleanTitle : `[Pauta] ${cleanTitle}`,
    description: sourceTask.description || "",
    status: "a_planificar",
    publicationStatus: "pendiente",
    priority: sourceTask.priority,
    category: campaign ? "Meta Ads" : sourceTask.category || "Meta Ads",
    contentType: AD_CONTENT_TYPES.includes(sourceTask.contentType)
      ? sourceTask.contentType
      : "Anuncio",
    platforms: [],
    platformStatuses: {},
    adPlan: {
      isAd: true,
      platforms: { META_ADS: "pendiente" },
      ...(campaign ? { campaignId: campaign.id, campaignName: campaign.name } : {}),
      ...(adSet ? { adSetId: adSet.id, adSetName: adSet.name } : {}),
      ...(campaign?.objective ? { objective: campaign.objective } : {}),
      ...(inheritedBudget ? { budget: inheritedBudget } : {}),
      ...(adSet?.audienceLabel ? { audience: adSet.audienceLabel } : {}),
      ...(resolvedEndDate && /^\d{4}-\d{2}-\d{2}$/.test(resolvedEndDate)
        ? { endDate: resolvedEndDate }
        : {}),
      ...(cleanEndTime && /^\d{2}:\d{2}$/.test(cleanEndTime) ? { endTime: cleanEndTime } : {}),
      sourceTaskId: sourceTask.id,
    },
    notes: sourceTask.notes || "",
    internalNotes: sourceTask.internalNotes
      ? `${sourceTask.internalNotes}\nOrigen: ${cleanTitle}`
      : `Origen: ${cleanTitle}`,
    planYear,
    planMonth,
    planDay,
    dayIndex: jsDay === 0 ? 6 : jsDay - 1,
    durationDays: 1,
    startTime: sourceTask.startTime || "10:00",
    endTime: cleanEndTime || sourceTask.endTime || "11:00",
    dueDate,
    assigneeIds: [...(sourceTask.assigneeIds ?? [])],
    createdBy,
    createdAt: new Date().toISOString(),
    subtasks: [],
    tags: ["pauta"],
    localPaths: sourceTask.localPaths ? [...sourceTask.localPaths] : undefined,
    driveRefs: sourceTask.driveRefs ? [...sourceTask.driveRefs] : undefined,
  };
}

export function resolveDurationPresetDate(
  sourceTask: TaskItem,
  startDayOffset: 0 | 1,
  preset: AdDurationPreset | "campaign_end",
  campaignEndDate?: string,
): string {
  if (preset === "campaign_end") return (campaignEndDate ?? "").slice(0, 10);
  const start = new Date(
    Date.UTC(sourceTask.planYear, sourceTask.planMonth, sourceTask.planDay + startDayOffset),
  );
  return computeDurationEndDate(
    start.getUTCFullYear(),
    start.getUTCMonth(),
    start.getUTCDate(),
    preset,
  );
}
