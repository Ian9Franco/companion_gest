import type { MetaEntityInsightRow } from "@/lib/meta/structureGraph";
import { parseActionsSummary } from "@/lib/meta/graph";

export type MetaAccountHealthSnapshot = {
  account_status?: number;
  disable_reason?: number;
  balance?: string;
  amount_spent?: string;
  spend_cap?: string;
  currency?: string;
  synced_at?: string;
};

export type MetaAlertItem = {
  id: string;
  severity: "critical" | "warning" | "info";
  kind:
    | "account_status"
    | "rejected_ad"
    | "issue_ad"
    | "pending_review"
    | "zero_spend"
    | "fatigue"
    | "mass_deactivation"
    | "recommendation";
  title: string;
  detail?: string;
  entityId?: string;
};

const ACCOUNT_STATUS_LABELS: Record<number, string> = {
  1: "Activa",
  2: "Desactivada",
  3: "Deuda / sin liquidar",
  7: "Pendiente de revisión",
  9: "En período de gracia",
  100: "Pendiente de cierre",
  101: "Cerrada",
};

export function describeAccountStatus(status: number | undefined): string {
  if (status == null) return "Desconocido";
  return ACCOUNT_STATUS_LABELS[status] ?? `Estado ${status}`;
}

export function healthSeverityFromStatus(status: number | undefined): "ok" | "warn" | "bad" {
  if (status == null || status === 1) return "ok";
  if (status === 3 || status === 2 || status === 101) return "bad";
  return "warn";
}

export function alertsFromAccountHealth(
  health: MetaAccountHealthSnapshot,
): MetaAlertItem[] {
  const alerts: MetaAlertItem[] = [];
  const status = health.account_status;
  if (status != null && status !== 1) {
    alerts.push({
      id: `acct_status_${status}`,
      severity: status === 3 ? "critical" : "warning",
      kind: "account_status",
      title: `Cuenta: ${describeAccountStatus(status)}`,
      detail:
        health.disable_reason != null && health.disable_reason !== 0
          ? `Motivo Meta #${health.disable_reason}`
          : undefined,
    });
  }
  return alerts;
}

const EFFECTIVE_STATUS_LABELS: Record<string, string> = {
  WITH_ISSUES:
    "Con problemas de entrega en Meta (revisá creativo, destino, presupuesto o facturación en Ads Manager)",
  DISAPPROVED: "Rechazado por políticas de Meta (requiere edición o apelación)",
  PENDING_REVIEW: "En revisión por Meta",
  PREAPPROVED: "Preaprobado por Meta",
  PENDING_BILLING_INFO: "Falta información de facturación en la cuenta",
  CAMPAIGN_PAUSED: "No se entrega porque la campaña está pausada",
  ADSET_PAUSED: "No se entrega porque el conjunto de anuncios está pausado",
  IN_PROCESS: "Procesando cambios en Meta",
  ARCHIVED: "Anuncio archivado",
  DELETED: "Anuncio eliminado",
};

export function describeAdEffectiveStatus(status: string): string {
  const key = status.trim().toUpperCase();
  return EFFECTIVE_STATUS_LABELS[key] ?? key.replace(/_/g, " ");
}

export type MetaAlertAdRow = {
  id: string;
  name?: string;
  effective_status?: string;
  issues_info?: Array<{ error_summary?: string; error_message?: string }>;
  creative?: { title?: string; thumbnail_url?: string };
};

export function alertsFromIssueAds(rows: MetaAlertAdRow[]): MetaAlertItem[] {
  const alerts: MetaAlertItem[] = [];
  for (const ad of rows) {
    const st = (ad.effective_status ?? "").toUpperCase();
    let kind: MetaAlertItem["kind"] = "issue_ad";
    let severity: MetaAlertItem["severity"] = "warning";
    if (st === "DISAPPROVED") {
      kind = "rejected_ad";
      severity = "critical";
    } else if (st === "PENDING_REVIEW") {
      kind = "pending_review";
      severity = "info";
    }
    const issueMsg = Array.isArray(ad.issues_info)
      ? ad.issues_info
          .map((i) => i.error_summary?.trim() || i.error_message?.trim() || "")
          .filter(Boolean)
          .join(" · ")
      : "";
    alerts.push({
      id: `ad_${ad.id}_${st}`,
      severity,
      kind,
      title: ad.name?.trim() || `Anuncio ${ad.id}`,
      detail: issueMsg || describeAdEffectiveStatus(st),
      entityId: ad.id,
    });
  }
  return alerts;
}

export const MASS_DEACTIVATION_THRESHOLD = 3;

export function alertsFromMassDeactivation(params: {
  clientId: string;
  deactivatedCount: number;
  dateKey?: string;
  threshold?: number;
}): MetaAlertItem | null {
  const threshold = params.threshold ?? MASS_DEACTIVATION_THRESHOLD;
  if (params.deactivatedCount < threshold) return null;
  const suffix = params.dateKey ?? new Date().toISOString().slice(0, 10);
  return {
    id: `mass_deactivation_${params.clientId}_${suffix}`,
    severity: "critical",
    kind: "mass_deactivation",
    title: `Anomalía: ${params.deactivatedCount} elementos desactivados`,
    detail: `Se desactivaron ${params.deactivatedCount} campañas, conjuntos o anuncios en una misma actualización de Meta Ads.`,
  };
}

export function alertsFromActiveCampaignSpend(
  campaigns: Array<{ externalId?: string; name: string; metaSevenDaySpend?: string }>,
): MetaAlertItem[] {
  const out: MetaAlertItem[] = [];
  for (const c of campaigns) {
    if (!c.externalId) continue;
    const raw = c.metaSevenDaySpend ?? "";
    const digits = raw.replace(/[^\d,.-]/g, "").replace(",", ".");
    const spend = Number(digits);
    if (raw && Number.isFinite(spend) && spend === 0) {
      out.push({
        id: `zero_spend_${c.externalId}`,
        severity: "warning",
        kind: "zero_spend",
        title: `Campaña activa sin gasto (7d): ${c.name}`,
        entityId: c.externalId,
      });
    }
  }
  return out;
}

/** High frequency + CTR drop between first/second half of insight window. */
export function alertsFromCreativeFatigue(
  adInsightRows: MetaEntityInsightRow[],
  adNames: Map<string, string>,
): MetaAlertItem[] {
  const byAd = new Map<string, MetaEntityInsightRow[]>();
  for (const row of adInsightRows) {
    if (!row.ad_id) continue;
    const list = byAd.get(row.ad_id) ?? [];
    list.push(row);
    byAd.set(row.ad_id, list);
  }

  const alerts: MetaAlertItem[] = [];
  for (const [adId, rows] of byAd) {
    const sorted = [...rows].sort((a, b) => a.date_start.localeCompare(b.date_start));
    if (sorted.length < 4) continue;
    const mid = Math.floor(sorted.length / 2);
    const first = sorted.slice(0, mid);
    const second = sorted.slice(mid);

    function halfMetrics(chunk: MetaEntityInsightRow[]) {
      let spend = 0;
      let clicks = 0;
      let impressions = 0;
      let freqW = 0;
      let freqImp = 0;
      let results = 0;
      for (const r of chunk) {
        spend += Number(r.spend ?? 0);
        clicks += Number(r.clicks ?? 0);
        impressions += Number(r.impressions ?? 0);
        results += parseActionsSummary(r.actions).results;
        const f = r.frequency != null ? Number(r.frequency) : null;
        const imp = Number(r.impressions ?? 0);
        if (f != null && imp > 0) {
          freqW += f * imp;
          freqImp += imp;
        }
      }
      const ctr = impressions > 0 ? clicks / impressions : 0;
      const freq = freqImp > 0 ? freqW / freqImp : null;
      const cpa = results > 0 ? spend / results : null;
      return { ctr, freq, cpa, spend };
    }

    const h1 = halfMetrics(first);
    const h2 = halfMetrics(second);
    if (h2.spend <= 0) continue;
    const highFreq = (h2.freq ?? 0) >= 3.2;
    const ctrDrop = h1.ctr > 0 && h2.ctr < h1.ctr * 0.8;
    const cpaRise =
      h1.cpa != null && h2.cpa != null && h1.cpa > 0 && h2.cpa > h1.cpa * 1.25;

    if (highFreq && (ctrDrop || cpaRise)) {
      alerts.push({
        id: `fatigue_${adId}`,
        severity: "warning",
        kind: "fatigue",
        title: `Fatiga creativa: ${adNames.get(adId) ?? adId}`,
        detail: `Freq ~${(h2.freq ?? 0).toFixed(1)} · CTR ${ctrDrop ? "en baja" : "estable"}${cpaRise ? " · CPA subiendo" : ""}`,
        entityId: adId,
      });
    }
  }
  return alerts;
}

const RECOMMENDATION_TYPE_LABELS: Record<string, { title: string; detail: string }> = {
  CREATIVE_FATIGUE: {
    title: "Fatiga creativa detectada por Meta",
    detail: "Probá renovar creativos o mezclar imágenes y videos para bajar el costo por resultado.",
  },
  CREATIVE_LIMITED: {
    title: "Diversificá los formatos creativos",
    detail: "Meta recomienda sumar variedad de formatos (imagen, video, carrusel) para mejorar eficiencia.",
  },
  AUCTION_OVERLAP: {
    title: "Superposición de subastas",
    detail: "Dos o más conjuntos compiten por la misma audiencia; considerá consolidarlos.",
  },
  BUDGET_LIMITED: {
    title: "Presupuesto limitado",
    detail: "El conjunto podría generar más resultados con mayor presupuesto o redistribución.",
  },
  COST_PER_RESULT: {
    title: "Oportunidad para bajar costo por resultado",
    detail: "Revisá segmentación, ubicaciones o creativos según la recomendación de Meta AI.",
  },
  ADVANTAGE_PLUS_AUDIENCE: {
    title: "Probar audiencia Advantage+",
    detail: "Meta sugiere ampliar audiencia con Advantage+ para mejorar la entrega.",
  },
  CTX_CREATION_PACKAGE: {
    title: "Optimizar paquete de campaña",
    detail: "Meta detectó ajustes de estructura que podrían reducir el CPA.",
  },
  LEARNING_LIMITED: {
    title: "Aprendizaje limitado",
    detail: "El conjunto no alcanza suficientes conversiones semanales para salir de aprendizaje.",
  },
};

export type MetaRecommendationAlertInput = {
  recommendation_signature?: string;
  type?: string;
  object_ids?: string[];
  importance?: string;
  title?: string;
  message?: string;
};

/**
 * Convierte recomendaciones oficiales de Meta (`/{ad_account_id}/recommendations`)
 * en `MetaAlertItem` compatibles con la vista de alertas existente.
 */
export function alertsFromRecommendations(
  rows: MetaRecommendationAlertInput[],
): MetaAlertItem[] {
  const alerts: MetaAlertItem[] = [];
  for (let i = 0; i < rows.length; i++) {
    const rec = rows[i]!;
    const rawType = (rec.type ?? "RECOMMENDATION").trim().toUpperCase();
    const mapped = RECOMMENDATION_TYPE_LABELS[rawType];
    const importance = (rec.importance ?? "").trim().toUpperCase();
    const severity: MetaAlertItem["severity"] =
      importance === "HIGH" || importance === "CRITICAL" ? "warning" : "info";
    const entityId = Array.isArray(rec.object_ids) && rec.object_ids[0] ? String(rec.object_ids[0]) : undefined;
    const sig = rec.recommendation_signature?.trim() || `${rawType}_${entityId ?? i}`;
    const affectedCount = Array.isArray(rec.object_ids) ? rec.object_ids.length : 0;
    const extraCount = affectedCount > 1 ? ` · ${affectedCount} objetos afectados` : "";
    alerts.push({
      id: `meta_rec_${sig}`,
      severity,
      kind: "recommendation",
      title: rec.title?.trim() || mapped?.title || `Recomendación Meta: ${rawType.replace(/_/g, " ")}`,
      detail: `${rec.message?.trim() || mapped?.detail || "Sugerencia oficial de optimización de Meta Ads Manager."}${extraCount}`,
      entityId,
    });
  }
  return alerts;
}