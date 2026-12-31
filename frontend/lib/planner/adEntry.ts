import type { PlatformPublishStatus, TaskItem } from "@/lib/types";
import type { PublicationState } from "@/lib/taskWorkflow";

export type AdPlatform = "META_ADS" | "GOOGLE_ADS" | "TIKTOK_ADS" | "LI_ADS";

export const AD_PLATFORMS: Array<{
  id: AdPlatform;
  shortLabel: string;
  label: string;
}> = [
  { id: "META_ADS", shortLabel: "Meta", label: "Meta Ads" },
  { id: "GOOGLE_ADS", shortLabel: "Google", label: "Google Ads" },
  { id: "TIKTOK_ADS", shortLabel: "TikTok", label: "TikTok Ads" },
  { id: "LI_ADS", shortLabel: "LI", label: "LinkedIn Ads" },
];

export const AD_OBJECTIVE_SUGGESTIONS = [
  "Ventas / Conversiones",
  "Mensajes (WhatsApp / IG)",
  "Tráfico",
  "Clientes potenciales (Leads)",
  "Reconocimiento",
  "Interacción",
] as const;

export const AD_PLATFORM_STATUS_META: Record<
  PlatformPublishStatus,
  { label: string; bg: string; fg: string; border: string }
> = {
  pendiente: {
    label: "A cargar",
    bg: "#FEE2E2",
    fg: "#991B1B",
    border: "#EF4444",
  },
  programado: {
    label: "Programado",
    bg: "#FFEDD5",
    fg: "#9A3412",
    border: "#F97316",
  },
  publicado: {
    label: "En pauta",
    bg: "#DCFCE7",
    fg: "#166534",
    border: "#22C55E",
  },
};

export const AD_PUBLICATION_LABELS: Record<PublicationState, string> = {
  pendiente: "A cargar",
  planificada: "Planificado",
  programada: "Programado",
  parcial: "Parcial",
  publicada: "En pauta",
  cancelada: "Cancelado",
};

export interface AdPlanDetails {
  /** Plataformas de pauta activas con su estado independiente. */
  platforms?: Partial<Record<AdPlatform, PlatformPublishStatus>>;
  /** Presupuesto estimado o asignado (ej. "$ 15.000/día" o "$ 150.000 total"). */
  budget?: string;
  /** Fecha de finalización ISO YYYY-MM-DD (opcional; vacío = continua). */
  endDate?: string;
  /** Objetivo de campaña (ej. "Mensajes (WhatsApp / IG)", "Ventas / Conversiones"). */
  objective?: string;
  /** Público objetivo (ej. "21-65 años · CABA y GBA"). */
  audience?: string;
}

const VALID_AD_PLATFORMS = new Set<string>(AD_PLATFORMS.map((p) => p.id));

export function isAdEntry(task?: Pick<TaskItem, "contentType"> | null): boolean {
  return task?.contentType === "Anuncio";
}

export function adStageLabel(state: PublicationState, isAd: boolean, defaultLabel: string): string {
  return isAd ? AD_PUBLICATION_LABELS[state] : defaultLabel;
}

export function activeAdPlatforms(task: Pick<TaskItem, "adPlan">): AdPlatform[] {
  const map = task.adPlan?.platforms;
  if (!map) return [];
  return AD_PLATFORMS.map((p) => p.id).filter((id) => map[id] !== undefined);
}

export function summarizeAdPlatformStatus(
  platforms?: Partial<Record<AdPlatform, PlatformPublishStatus>>,
): PublicationState {
  if (!platforms) return "pendiente";
  const states = AD_PLATFORMS.map((p) => platforms[p.id]).filter(
    (st): st is PlatformPublishStatus => st !== undefined,
  );
  if (states.length && states.every((s) => s === "publicado")) return "publicada";
  if (states.includes("publicado")) return "parcial";
  if (states.includes("programado")) return "programada";
  return "pendiente";
}

export function patchAdPlatformStatus(
  task: TaskItem,
  platform: AdPlatform,
  remove = false,
): Partial<TaskItem> {
  const currentPlan: AdPlanDetails = task.adPlan ?? {};
  const nextPlatforms: Partial<Record<AdPlatform, PlatformPublishStatus>> = {
    ...(currentPlan.platforms ?? {}),
  };
  const wasActive = nextPlatforms[platform] !== undefined;
  const currentStatus = nextPlatforms[platform] ?? "pendiente";

  if (remove) {
    delete nextPlatforms[platform];
  } else if (!wasActive) {
    nextPlatforms[platform] = "pendiente";
  } else if (currentStatus === "pendiente") {
    nextPlatforms[platform] = "programado";
  } else if (currentStatus === "programado") {
    nextPlatforms[platform] = "publicado";
  } else {
    nextPlatforms[platform] = "pendiente";
  }

  const nextState = summarizeAdPlatformStatus(nextPlatforms);
  const previous = task.publicationStatus;

  return {
    adPlan: {
      ...currentPlan,
      platforms: nextPlatforms,
    },
    publicationStatus:
      nextState === "pendiente" && (previous === "planificada" || previous === "cancelada")
        ? previous
        : nextState,
  };
}

export function patchAdPlanFields(
  task: TaskItem,
  patch: Partial<Omit<AdPlanDetails, "platforms">>,
): Partial<TaskItem> {
  return {
    adPlan: {
      ...(task.adPlan ?? {}),
      ...patch,
    },
  };
}

export function formatShortEndDate(iso?: string): string {
  const raw = (iso ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return "";
  const [, mm, dd] = raw.split("-");
  return `${dd}/${mm}`;
}

export function summarizeAdPlan(task: Pick<TaskItem, "adPlan">): string {
  const plan = task.adPlan;
  if (!plan) return "";
  const parts: string[] = [];
  if (plan.budget?.trim()) parts.push(plan.budget.trim());
  const shortEnd = formatShortEndDate(plan.endDate);
  if (shortEnd) parts.push(`Hasta ${shortEnd}`);
  if (plan.objective?.trim()) parts.push(plan.objective.trim());
  if (plan.audience?.trim()) parts.push(plan.audience.trim());
  return parts.join(" · ");
}

export function parseAdPlan(raw: unknown): AdPlanDetails | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const platforms: Partial<Record<AdPlatform, PlatformPublishStatus>> = {};
  if (obj.platforms && typeof obj.platforms === "object" && !Array.isArray(obj.platforms)) {
    for (const [k, v] of Object.entries(obj.platforms as Record<string, unknown>)) {
      if (
        VALID_AD_PLATFORMS.has(k) &&
        (v === "pendiente" || v === "programado" || v === "publicado")
      ) {
        platforms[k as AdPlatform] = v;
      }
    }
  }
  const budget = typeof obj.budget === "string" && obj.budget.trim() ? obj.budget.trim() : undefined;
  const endDate =
    typeof obj.endDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(obj.endDate.trim())
      ? obj.endDate.trim()
      : undefined;
  const objective =
    typeof obj.objective === "string" && obj.objective.trim() ? obj.objective.trim() : undefined;
  const audience =
    typeof obj.audience === "string" && obj.audience.trim() ? obj.audience.trim() : undefined;

  if (!Object.keys(platforms).length && !budget && !endDate && !objective && !audience) {
    return undefined;
  }

  return {
    ...(Object.keys(platforms).length ? { platforms } : {}),
    ...(budget ? { budget } : {}),
    ...(endDate ? { endDate } : {}),
    ...(objective ? { objective } : {}),
    ...(audience ? { audience } : {}),
  };
}

export function serializeAdPlan(plan?: AdPlanDetails): AdPlanDetails | undefined {
  return parseAdPlan(plan);
}
