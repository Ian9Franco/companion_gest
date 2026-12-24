import type { ClientAd, ClientAdSet, ClientCampaign } from "@/lib/types";

const COMPLETED_EFFECTIVE = new Set(["COMPLETED", "ARCHIVED"]);

const DELIVERY_OR_ACTION_ISSUE_EFFECTIVE = new Set([
  "WITH_ISSUES",
  "DISAPPROVED",
  "PENDING_BILLING_INFO",
  "CAMPAIGN_PAUSED",
  "ADSET_PAUSED",
]);

const HARD_ERROR_EFFECTIVE = new Set([
  "WITH_ISSUES",
  "DISAPPROVED",
  "PENDING_BILLING_INFO",
]);

export type CampaignStatusFilter = "active" | "inactive" | "all";

export type CampaignDeliveryState = {
  delivering: boolean;
  /** Categoría visual: entregando, finalizada por fecha, error real o sin entrega (conjuntos/anuncios off). */
  kind: "delivering" | "ended" | "error" | "no_delivery" | "paused";
  label: string;
  reason?: string;
};

export function normalizeMetaEffectiveStatus(raw?: string | null): string {
  return (raw ?? "").trim().toUpperCase();
}

export function metaEffectiveStatusHasDeliveryOrActionIssue(status?: string | null): boolean {
  const s = normalizeMetaEffectiveStatus(status);
  if (!s) return false;
  if (DELIVERY_OR_ACTION_ISSUE_EFFECTIVE.has(s)) return true;
  if (s.includes("ISSUE")) return true;
  return false;
}

function metaEffectiveStatusHasHardError(status?: string | null): boolean {
  const s = normalizeMetaEffectiveStatus(status);
  if (!s) return false;
  if (HARD_ERROR_EFFECTIVE.has(s)) return true;
  if (s.includes("ISSUE")) return true;
  return false;
}

export function isMetaCampaignCompleted(camp: ClientCampaign, now = new Date()): boolean {
  if (camp.channel !== "Meta Ads" || !camp.metaSynced) return false;

  const eff = normalizeMetaEffectiveStatus(camp.metaEffectiveStatus);
  if (COMPLETED_EFFECTIVE.has(eff)) return true;

  const endRaw = camp.endDate?.trim();
  if (endRaw) {
    const end = new Date(endRaw.length <= 10 ? `${endRaw}T23:59:59` : endRaw);
    if (!Number.isNaN(end.getTime()) && end.getTime() < now.getTime()) return true;
  }

  return false;
}

function adHasIssue(ad: ClientAd): boolean {
  if (metaEffectiveStatusHasDeliveryOrActionIssue(ad.metaEffectiveStatus)) return true;
  return Boolean(ad.metaSynced && ad.status === "borrador");
}

function adHasHardError(ad: ClientAd): boolean {
  if (metaEffectiveStatusHasHardError(ad.metaEffectiveStatus)) return true;
  return Boolean(ad.metaSynced && ad.status === "borrador");
}

function adSetHasIssue(adSet: ClientAdSet): boolean {
  if (metaEffectiveStatusHasDeliveryOrActionIssue(adSet.metaEffectiveStatus)) return true;
  return (adSet.ads ?? []).some(adHasIssue);
}

function adSetHasHardError(adSet: ClientAdSet): boolean {
  if (metaEffectiveStatusHasHardError(adSet.metaEffectiveStatus)) return true;
  return (adSet.ads ?? []).some(adHasHardError);
}

/** Entrega / acciones con problema (como en Ads Manager: errores en conjunto o anuncio). */
export function campaignHasDeliveryOrActionIssue(camp: ClientCampaign): boolean {
  if (camp.channel !== "Meta Ads" || !camp.metaSynced) return false;
  if (metaEffectiveStatusHasDeliveryOrActionIssue(camp.metaEffectiveStatus)) return true;
  return (camp.adSets ?? []).some(adSetHasIssue);
}

function campaignHasHardError(camp: ClientCampaign): boolean {
  if (metaEffectiveStatusHasHardError(camp.metaEffectiveStatus)) return true;
  return (camp.adSets ?? []).some(adSetHasHardError);
}

/**
 * Determina si una campaña está realmente entregando o por qué no entrega:
 * - Si está finalizada por fecha / COMPLETED / ARCHIVED → `ended` (no es error).
 * - Si está pausada (`status !== "activa"`) → `paused`.
 * - Si tiene error duro (`WITH_ISSUES`, `DISAPPROVED`, `PENDING_BILLING_INFO`) → `error`.
 * - Si está activa pero no tiene conjuntos/anuncios activos → `no_delivery`.
 * - En caso contrario → `delivering`.
 */
export function getCampaignDeliveryState(
  camp: ClientCampaign,
  now = new Date(),
): CampaignDeliveryState {
  if (isMetaCampaignCompleted(camp, now)) {
    return {
      delivering: false,
      kind: "ended",
      label: "Finalizada",
      reason: camp.endDate ? `Finalizó el ${camp.endDate.slice(0, 10)}` : "Completada en Meta",
    };
  }

  if (camp.status !== "activa") {
    return {
      delivering: false,
      kind: "paused",
      label: camp.status === "pausada" ? "Pausada" : "Inactiva",
    };
  }

  // Campañas manuales (no sincronizadas con Meta): las consideramos entregando si están activas.
  if (camp.channel !== "Meta Ads" || !camp.metaSynced) {
    return { delivering: true, kind: "delivering", label: "Con entrega" };
  }

  const eff = normalizeMetaEffectiveStatus(camp.metaEffectiveStatus);
  const hardErr = campaignHasHardError(camp);

  if (eff && eff !== "ACTIVE" && !COMPLETED_EFFECTIVE.has(eff)) {
    if (hardErr) {
      return {
        delivering: false,
        kind: "error",
        label: "Error de entrega",
        reason: `Estado efectivo: ${eff}`,
      };
    }
    return {
      delivering: false,
      kind: "no_delivery",
      label: "Sin entrega",
      reason: `Estado efectivo: ${eff}`,
    };
  }

  const adSets = camp.adSets ?? [];
  if (adSets.length > 0) {
    const activeAdSets = adSets.filter((s) => s.status === "activo");
    if (activeAdSets.length === 0) {
      return {
        delivering: false,
        kind: hardErr ? "error" : "no_delivery",
        label: hardErr ? "Error de entrega" : "Sin entrega",
        reason: "Conjuntos desactivados",
      };
    }
    const activeAds = activeAdSets.flatMap((s) => s.ads ?? []).filter((a) => a.status === "activo");
    if (activeAds.length === 0) {
      return {
        delivering: false,
        kind: hardErr ? "error" : "no_delivery",
        label: hardErr ? "Error de entrega" : "Sin entrega",
        reason: "No hay anuncios activos",
      };
    }
  }

  if (hardErr) {
    return {
      delivering: true,
      kind: "delivering",
      label: "Con entrega",
      reason: "Tiene anuncios/conjuntos con alerta",
    };
  }

  return { delivering: true, kind: "delivering", label: "Con entrega" };
}

export function filterMetaCampaignsForView(
  campaigns: ClientCampaign[],
  options: {
    hideCompleted?: boolean;
    onlyIssues: boolean;
    statusFilter?: CampaignStatusFilter;
    onlyDelivering?: boolean;
  },
  now = new Date(),
): ClientCampaign[] {
  return campaigns.filter((camp) => {
    if (options.onlyIssues) {
      if (camp.channel !== "Meta Ads" || !camp.metaSynced) return false;
      return campaignHasDeliveryOrActionIssue(camp);
    }

    if (options.statusFilter) {
      if (options.statusFilter === "active" && camp.status !== "activa") return false;
      if (options.statusFilter === "inactive" && camp.status === "activa") return false;
    } else if (options.hideCompleted && isMetaCampaignCompleted(camp, now)) {
      return false;
    }

    if (options.onlyDelivering) {
      return getCampaignDeliveryState(camp, now).delivering;
    }

    return true;
  });
}
