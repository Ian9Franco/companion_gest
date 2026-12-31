import type { ClientCampaign, TaskItem } from "@/lib/types";
import type { OrganicMediaItem } from "@/lib/meta/organicMediaGraph";
import { isAdEntry } from "@/lib/planner/adEntry";

export type AdEndDateAlertKind = "expired_still_active" | "expiring_soon" | "expired";

export interface AdEndDateAlert {
  kind: AdEndDateAlertKind;
  endDate: string;
  daysUntilEnd: number;
  label: string;
  detail: string;
}

export interface BoostSuggestion {
  postId: string;
  ratio: number;
  engagement: number;
  medianEngagement: number;
  label: string;
}

/**
 * URL interna al Campaign Manager (pestaña Marketing & Ads) de un cliente en Companion.
 */
export function buildClientCampaignManagerHref(
  clientId: string,
  opts?: { entityName?: string; entityLevel?: "campaña" | "conjunto" | "anuncio" },
): string {
  const base = `/clients/${encodeURIComponent(clientId)}?tab=marketing`;
  if (opts?.entityName?.trim()) {
    const params = new URLSearchParams({
      metaEntityName: opts.entityName.trim(),
      metaEntityLevel: opts.entityLevel ?? "anuncio",
    });
    return `${base}&${params.toString()}`;
  }
  return base;
}

function parseIsoDayUtc(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

function formatShortIso(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  return m ? `${m[3]}/${m[2]}` : iso;
}

function isLinkedAdStillActiveInMeta(
  task: TaskItem,
  campaigns?: ClientCampaign[],
): boolean {
  const matchedId = task.verification?.matchedExternalId;
  const targetCampId = task.adPlan?.campaignId;
  const targetAdSetId = task.adPlan?.adSetId;

  for (const camp of campaigns ?? []) {
    if (camp.channel !== "Meta Ads" || camp.metaAbsent) continue;
    for (const adSet of camp.adSets ?? []) {
      if (adSet.metaAbsent) continue;
      for (const ad of adSet.ads ?? []) {
        if (ad.metaAbsent) continue;
        if (matchedId && ad.externalId === matchedId) {
          return ad.status === "activo" || ad.metaEffectiveStatus === "ACTIVE";
        }
      }
    }
    if (
      !matchedId &&
      targetCampId &&
      (camp.externalId === targetCampId || camp.id === targetCampId)
    ) {
      if (targetAdSetId) {
        const set = (camp.adSets ?? []).find(
          (s) => !s.metaAbsent && (s.externalId === targetAdSetId || s.id === targetAdSetId),
        );
        if (set && set.status === "activo") return true;
      } else if (camp.status === "activa") {
        return true;
      }
    }
  }
  return false;
}

/**
 * Detecta anuncios cuya fecha de fin venció (especialmente si siguen activos en Meta)
 * o que vencen en las próximas 48 horas.
 */
export function evaluateAdEndDateAlert(
  task: TaskItem,
  campaigns?: ClientCampaign[],
  todayIso?: string,
): AdEndDateAlert | null {
  if (!isAdEntry(task)) return null;
  if (task.status === "descartada" || task.publicationStatus === "cancelada") return null;
  const endDate = task.adPlan?.endDate?.trim();
  if (!endDate) return null;

  const endMs = parseIsoDayUtc(endDate);
  const nowDayIso = todayIso ?? new Date().toISOString().slice(0, 10);
  const todayMs = parseIsoDayUtc(nowDayIso);
  if (endMs == null || todayMs == null) return null;

  const daysUntilEnd = Math.round((endMs - todayMs) / 86_400_000);
  const shortEnd = formatShortIso(endDate);

  if (daysUntilEnd < 0) {
    if (isLinkedAdStillActiveInMeta(task, campaigns)) {
      return {
        kind: "expired_still_active",
        endDate,
        daysUntilEnd,
        label: `Venció ${shortEnd} · Sigue activo`,
        detail: `La fecha de fin (${shortEnd}) ya pasó pero la campaña/anuncio sigue activo en Meta Ads.`,
      };
    }
    return {
      kind: "expired",
      endDate,
      daysUntilEnd,
      label: `Venció ${shortEnd}`,
      detail: `La fecha de fin planificada (${shortEnd}) ya pasó.`,
    };
  }

  if (daysUntilEnd <= 2) {
    const label =
      daysUntilEnd === 0
        ? "Vence hoy"
        : daysUntilEnd === 1
          ? "Vence mañana"
          : `Vence en ${daysUntilEnd}d`;
    return {
      kind: "expiring_soon",
      endDate,
      daysUntilEnd,
      label,
      detail: `Este anuncio tiene fecha de finalización el ${shortEnd}${task.adPlan?.endTime ? ` a las ${task.adPlan.endTime}` : ""}.`,
    };
  }

  return null;
}

function postEngagementScore(post: OrganicMediaItem): number {
  const likes = Number(post.like_count ?? 0);
  const comments = Number(post.comments_count ?? 0);
  const shares = Number(post.shares_count ?? 0);
  return likes + comments * 2 + shares * 3;
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1]! + sorted[mid]!) / 2
    : sorted[mid]!;
}

/**
 * Sugiere "Pautar este post" cuando una publicación orgánica ya verificada supera
 * 1.3× la mediana de engagement de los posts del mismo cliente (mínimo 3 posts).
 */
export function computeBoostSuggestion(
  task: TaskItem,
  organicPosts: OrganicMediaItem[] | undefined,
  options?: { minRatio?: number; minSample?: number },
): BoostSuggestion | null {
  if (isAdEntry(task) || task.tags?.includes("nota_interna")) return null;
  if (task.verification?.status !== "verified" || !task.verification.matchedExternalId) return null;
  if (!organicPosts?.length) return null;

  const minSample = options?.minSample ?? 3;
  const minRatio = options?.minRatio ?? 1.3;
  const scoredPosts = organicPosts.map((p) => ({ id: p.id, eng: postEngagementScore(p) }));
  if (scoredPosts.length < minSample) return null;

  const target = scoredPosts.find((p) => p.id === task.verification?.matchedExternalId);
  if (!target || target.eng <= 0) return null;

  const med = median(scoredPosts.map((p) => p.eng));
  if (med <= 0) return null;

  const ratio = Number((target.eng / med).toFixed(2));
  if (ratio < minRatio) return null;

  return {
    postId: target.id,
    ratio,
    engagement: target.eng,
    medianEngagement: med,
    label: `${ratio.toFixed(1)}× rend. · Pautar`,
  };
}
