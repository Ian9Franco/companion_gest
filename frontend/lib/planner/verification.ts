/**
 * Fase 2 — Doble check automático (Orgánico IG + Pauta Meta Ads).
 * Motor puro: no accede a DB. El runner del cron (`autoVerifyRunner.ts`) le pasa
 * los datos ya aislados por flavor + cliente + cuenta vinculada.
 *
 * Regla de oro (fail-safe): ante ambigüedad NUNCA se marca `verified`.
 */
import type { ClientCampaign, TaskItem } from "@/lib/types";
import {
  matchPlannedPieceToOrganic,
  type OrganicItemCandidate,
} from "@/lib/planner/matchOrganicPost";
import { isAdEntry } from "@/lib/planner/adEntry";

export type PlannerVerificationStatus =
  | "unverified"
  | "suggested"
  | "verified"
  | "missing"
  | "dismissed";

export type PlannerVerificationSource = "instagram_feed" | "instagram_story" | "meta_ads";

export interface PlannerVerification {
  status: PlannerVerificationStatus;
  source?: PlannerVerificationSource;
  score?: number;
  matchedExternalId?: string;
  matchedPermalink?: string;
  matchedThumbnail?: string;
  matchedLabel?: string;
  /** IDs descartados por el usuario: nunca se vuelven a sugerir para esta entrada. */
  rejectedIds?: string[];
  /** Huella perceptual `dHash` (16 chars hex) de la última versión aprobada del flyer. */
  refHash?: string;
  /** Identificador del adjunto (ej. `driveRefs[0]`) que generó `refHash` (si cambia v1→v2, se recalcula). */
  refHashSource?: string;
  /** Distancia de Hamming (0..64) cuando el match se evaluó por `dHash`. */
  visualDistance?: number;
  /** True si Gemini Vision resolvió un empate o zona gris. */
  tiebreakUsed?: boolean;
  checkedAt?: string;
  verifiedAt?: string;
  autoChanged?: boolean;
}

export const AUTO_VERIFY_SCORE = 80;
export const SUGGEST_SCORE = 40;
/** Margen mínimo entre el mejor candidato y el segundo para considerar el match inequívoco. */
export const UNIQUE_MARGIN = 15;
/** Horas sin detectar luego del horario programado para marcar `missing`. */
export const MISSING_AFTER_HOURS = 3;
export const SYSTEM_ACTOR = "system:auto-check";

const AD_WINDOW_BEFORE_MS = 12 * 3600_000;
const AD_WINDOW_AFTER_MS = 72 * 3600_000;
const VALID_STATUS = new Set<PlannerVerificationStatus>([
  "unverified",
  "suggested",
  "verified",
  "missing",
  "dismissed",
]);
const VALID_SOURCE = new Set<PlannerVerificationSource>([
  "instagram_feed",
  "instagram_story",
  "meta_ads",
]);

function str(v: unknown, max = 500): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined;
}

export function parseVerification(raw: unknown): PlannerVerification | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const o = raw as Record<string, unknown>;
  const status = o.status as PlannerVerificationStatus;
  if (!VALID_STATUS.has(status)) return undefined;
  const source = VALID_SOURCE.has(o.source as PlannerVerificationSource)
    ? (o.source as PlannerVerificationSource)
    : undefined;
  const score = Number(o.score);
  const rejectedIds = Array.isArray(o.rejectedIds)
    ? o.rejectedIds.filter((x): x is string => typeof x === "string" && !!x.trim()).slice(0, 50)
    : [];
  const visualDistance = Number(o.visualDistance);
  const refHash =
    typeof o.refHash === "string" && /^[0-9a-f]{16}$/i.test(o.refHash.trim())
      ? o.refHash.trim().toLowerCase()
      : undefined;
  return {
    status,
    ...(source ? { source } : {}),
    ...(Number.isFinite(score) ? { score: Math.max(0, Math.min(100, Math.round(score))) } : {}),
    ...(str(o.matchedExternalId, 120) ? { matchedExternalId: str(o.matchedExternalId, 120) } : {}),
    ...(str(o.matchedPermalink, 600) ? { matchedPermalink: str(o.matchedPermalink, 600) } : {}),
    ...(str(o.matchedThumbnail, 1200) ? { matchedThumbnail: str(o.matchedThumbnail, 1200) } : {}),
    ...(str(o.matchedLabel, 200) ? { matchedLabel: str(o.matchedLabel, 200) } : {}),
    ...(rejectedIds.length ? { rejectedIds } : {}),
    ...(refHash ? { refHash } : {}),
    ...(str(o.refHashSource, 200) ? { refHashSource: str(o.refHashSource, 200) } : {}),
    ...(Number.isFinite(visualDistance)
      ? { visualDistance: Math.max(0, Math.min(64, Math.round(visualDistance))) }
      : {}),
    ...(o.tiebreakUsed === true ? { tiebreakUsed: true } : {}),
    ...(str(o.checkedAt, 40) ? { checkedAt: str(o.checkedAt, 40) } : {}),
    ...(str(o.verifiedAt, 40) ? { verifiedAt: str(o.verifiedAt, 40) } : {}),
    ...(o.autoChanged === true ? { autoChanged: true } : {}),
  };
}

/** Fecha/hora programada en ART (UTC-3) → epoch ms. */
export function plannedTimestampMs(
  task: Pick<TaskItem, "planYear" | "planMonth" | "planDay" | "startTime">,
): number {
  const [hh, mm] = /^\d{1,2}:\d{2}$/.test(task.startTime ?? "")
    ? task.startTime.split(":").map(Number)
    : [10, 0];
  return Date.UTC(task.planYear, task.planMonth, task.planDay, hh + 3, mm);
}

export type EntryKind = "ad" | "story" | "feed" | null;

export function entryKind(task: TaskItem): EntryKind {
  if (task.tags?.includes("nota_interna") || task.itemType === "task") return null;
  if (isAdEntry(task)) return task.adPlan?.platforms?.META_ADS !== undefined ? "ad" : null;
  const ct = (task.contentType ?? "").toLowerCase();
  const has = (id: string) => task.platforms.includes(id as never) || Boolean(task.platformStatuses?.[id as never]);
  if (ct === "historia" || (has("IH") && !has("IG"))) return "story";
  if (has("IG")) return "feed";
  return null;
}

export interface MetaAdCandidate {
  id: string;
  name: string;
  campaignId?: string;
  adSetId?: string;
  createdTime?: string;
  active: boolean;
  thumbnail?: string;
  primaryText?: string;
}

export function flattenMetaAds(campaigns?: ClientCampaign[]): MetaAdCandidate[] {
  const out: MetaAdCandidate[] = [];
  for (const c of campaigns ?? []) {
    if (c.channel !== "Meta Ads") continue;
    for (const s of c.adSets ?? []) {
      for (const ad of s.ads ?? []) {
        if (!ad.externalId || ad.metaAbsent) continue;
        out.push({
          id: ad.externalId,
          name: ad.name,
          campaignId: c.externalId || c.id,
          adSetId: s.externalId || s.id,
          createdTime: ad.createdTime,
          active: ad.status === "activo" || ad.metaEffectiveStatus === "ACTIVE",
          thumbnail: ad.creativeThumbnailUrl,
          primaryText: ad.primaryText,
        });
      }
    }
  }
  return out;
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\[pauta\]/g, " ")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function textSimilarity(a: string, b: string): number {
  const ta = new Set(normalize(a).split(" ").filter((t) => t.length >= 3));
  const tb = new Set(normalize(b).split(" ").filter((t) => t.length >= 3));
  if (!ta.size || !tb.size) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared += 1;
  return shared / Math.min(ta.size, tb.size);
}

interface Scored<T> {
  item: T;
  score: number;
  identity: boolean;
}

export interface EvaluationResult {
  status: Exclude<PlannerVerificationStatus, "dismissed">;
  source: PlannerVerificationSource;
  score: number;
  matchedExternalId?: string;
  matchedPermalink?: string;
  matchedThumbnail?: string;
  matchedLabel?: string;
}

function pickBest<T>(scored: Scored<T>[]): {
  best?: Scored<T>;
  unique: boolean;
} {
  const sorted = [...scored].sort((a, b) => b.score - a.score);
  const best = sorted[0];
  const second = sorted[1];
  return { best, unique: !second || best.score - second.score >= UNIQUE_MARGIN };
}

export function evaluateAdEntry(
  task: TaskItem,
  ads: MetaAdCandidate[],
  claimed: Set<string>,
): EvaluationResult {
  const plan = task.adPlan ?? {};
  const planned = plannedTimestampMs(task);
  const title = `${task.title ?? ""} ${task.notes ?? ""}`;
  const rejected = new Set(task.verification?.rejectedIds ?? []);

  // Candado 2: si la entrada está vinculada a campaña/conjunto, solo se miran esos anuncios.
  const pool = ads.filter((ad) => {
    if (claimed.has(ad.id) || rejected.has(ad.id)) return false;
    if (plan.adSetId) return ad.adSetId === plan.adSetId;
    if (plan.campaignId) return ad.campaignId === plan.campaignId;
    return true;
  });

  const scored: Scored<MetaAdCandidate>[] = pool.map((ad) => {
    if (task.verification?.matchedExternalId === ad.id) {
      return { item: ad, score: 100, identity: true };
    }
    let score = 0;
    let identity = false;
    if (plan.adSetId && ad.adSetId === plan.adSetId) {
      score += 35;
      identity = true;
    } else if (plan.campaignId && ad.campaignId === plan.campaignId) {
      score += 20;
    }
    const created = ad.createdTime ? Date.parse(ad.createdTime) : NaN;
    if (Number.isFinite(created)) {
      const diff = created - planned;
      if (diff >= -AD_WINDOW_BEFORE_MS && diff <= AD_WINDOW_AFTER_MS) score += 25;
      else score -= 30;
    }
    const sim = Math.max(
      textSimilarity(title, ad.name),
      ad.primaryText ? textSimilarity(title, ad.primaryText) : 0,
    );
    score += Math.round(sim * 40);
    if (!ad.active) score -= 10;
    return { item: ad, score: Math.max(0, Math.min(100, score)), identity: identity && sim >= 0.4 };
  });

  const { best, unique } = pickBest(scored);
  if (!best || best.score < SUGGEST_SCORE) {
    return { status: "unverified", source: "meta_ads", score: best?.score ?? 0 };
  }
  const meta = {
    source: "meta_ads" as const,
    score: best.score,
    matchedExternalId: best.item.id,
    matchedThumbnail: best.item.thumbnail,
    matchedLabel: best.item.name,
  };
  const verified = best.score >= AUTO_VERIFY_SCORE && unique && best.identity && best.item.active;
  return { status: verified ? "verified" : "suggested", ...meta };
}

export function evaluateOrganicEntry(
  task: TaskItem,
  kind: "feed" | "story",
  items: OrganicItemCandidate[],
  claimed: Set<string>,
): EvaluationResult {
  const source = kind === "story" ? "instagram_story" : "instagram_feed";
  const rejected = new Set(task.verification?.rejectedIds ?? []);
  const wantStory = kind === "story";
  const pool = items.filter(
    (it) =>
      !claimed.has(it.id) &&
      !rejected.has(it.id) &&
      ((it.media_type ?? "").toUpperCase() === "STORY") === wantStory,
  );
  const piece = {
    id: task.id,
    title: task.title,
    caption: task.notes,
    format: wantStory ? "story" : task.contentType,
    plannedDate: new Date(plannedTimestampMs(task)).toISOString(),
    matchedExternalId: task.verification?.matchedExternalId,
    matchedPermalink: task.verification?.matchedPermalink,
  };

  const scored: Scored<OrganicItemCandidate>[] = pool.map((it) => {
    const r = matchPlannedPieceToOrganic(piece, [it]);
    const exact = r.reasons.includes("exact_id") || r.reasons.includes("exact_permalink");
    const textPts = Number(
      r.reasons.find((x) => x.startsWith("text_similarity:"))?.split(":")[1] ?? 0,
    );
    // Feed: identidad = copy coincidente fuerte. Story: solo texto inequívoco (caption/link).
    let identity = exact || textPts >= 27;
    let score = r.score;
    if (wantStory && !exact) {
      const sim = it.caption ? textSimilarity(`${task.title} ${task.notes}`, it.caption) : 0;
      identity = sim >= 0.6;
      score = Math.min(100, r.score + Math.round(sim * 45));
      if (!identity) score = Math.min(score, AUTO_VERIFY_SCORE - 1);
    }
    return { item: it, score, identity };
  });

  const { best, unique } = pickBest(scored);
  if (!best || best.score < SUGGEST_SCORE) {
    return { status: "unverified", source, score: best?.score ?? 0 };
  }
  const verified = best.score >= AUTO_VERIFY_SCORE && unique && best.identity;
  return {
    status: verified ? "verified" : "suggested",
    source,
    score: best.score,
    matchedExternalId: best.item.id,
    matchedPermalink: best.item.permalink,
    matchedLabel: (best.item.caption ?? "").slice(0, 120) || undefined,
  };
}

/**
 * Patch de `TaskItem` para un resultado. Solo `verified` cambia el estado de publicación.
 * Nunca pisa una decisión humana (`dismissed`) ni una verificación previa.
 */
export function verificationPatch(
  task: TaskItem,
  result: EvaluationResult | { status: "missing"; source: PlannerVerificationSource; score: number },
  nowIso: string,
  opts: { auto: boolean; actor: string } = { auto: true, actor: SYSTEM_ACTOR },
): Partial<TaskItem> {
  const prev = task.verification;
  const verification: PlannerVerification = {
    ...(prev?.rejectedIds?.length ? { rejectedIds: prev.rejectedIds } : {}),
    status: result.status,
    source: result.source,
    score: result.score,
    checkedAt: nowIso,
    ...("matchedExternalId" in result && result.matchedExternalId
      ? {
          matchedExternalId: result.matchedExternalId,
          matchedPermalink: result.matchedPermalink,
          matchedThumbnail: result.matchedThumbnail,
          matchedLabel: result.matchedLabel,
        }
      : {}),
  };
  if (result.status !== "verified") return { verification };

  verification.verifiedAt = nowIso;
  verification.autoChanged = opts.auto;
  const stamp = { by: opts.actor, at: nowIso };
  if (result.source === "meta_ads") {
    return {
      verification,
      publicationStatus: "publicada",
      publicationChange: stamp,
      adPlan: {
        ...(task.adPlan ?? {}),
        platforms: { ...(task.adPlan?.platforms ?? {}), META_ADS: "publicado" },
      },
    };
  }
  const platform: "IH" | "IG" = result.source === "instagram_story" ? "IH" : "IG";
  const platformStatuses = { ...(task.platformStatuses ?? {}), [platform]: "publicado" as const };
  const platforms = Array.from(new Set([...task.platforms, platform]));
  const allDone = platforms.every((p) => platformStatuses[p] === "publicado");
  return {
    verification,
    platforms,
    platformStatuses,
    publicationStatus: allDone ? "publicada" : "parcial",
    publicationChange: stamp,
  };
}

/** Confirmación humana de una sugerencia (1 clic). */
export function confirmSuggestionPatch(task: TaskItem, actorId: string): Partial<TaskItem> {
  const v = task.verification;
  if (!v?.source) return {};
  return verificationPatch(
    task,
    {
      status: "verified",
      source: v.source,
      score: v.score ?? 0,
      matchedExternalId: v.matchedExternalId,
      matchedPermalink: v.matchedPermalink,
      matchedThumbnail: v.matchedThumbnail,
      matchedLabel: v.matchedLabel,
    },
    new Date().toISOString(),
    { auto: false, actor: actorId },
  );
}

/** Descartar sugerencia: guarda el ID rechazado para no volver a proponerlo. */
export function dismissSuggestionPatch(task: TaskItem): Partial<TaskItem> {
  const v = task.verification;
  const rejected = new Set(v?.rejectedIds ?? []);
  if (v?.matchedExternalId) rejected.add(v.matchedExternalId);
  return {
    verification: {
      status: "unverified",
      ...(v?.source ? { source: v.source } : {}),
      rejectedIds: Array.from(rejected),
      checkedAt: new Date().toISOString(),
    },
  };
}

/** Entrada elegible para chequeo automático (vencida, no cerrada, no verificada). */
export function isEligibleForAutoCheck(task: TaskItem, nowMs: number, maxAgeDays = 7): boolean {
  if (!entryKind(task)) return false;
  if (task.status === "descartada") return false;
  const pub = task.publicationStatus;
  if (pub === "publicada" || pub === "cancelada") return false;
  if (task.verification?.status === "verified") return false;
  const planned = plannedTimestampMs(task);
  return planned <= nowMs && nowMs - planned <= maxAgeDays * 86_400_000;
}
