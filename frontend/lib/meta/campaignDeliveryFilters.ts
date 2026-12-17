import type { ClientAd, ClientAdSet, ClientCampaign } from "@/lib/types";

const COMPLETED_EFFECTIVE = new Set(["COMPLETED", "ARCHIVED"]);

const DELIVERY_OR_ACTION_ISSUE_EFFECTIVE = new Set([
  "WITH_ISSUES",
  "DISAPPROVED",
  "PENDING_BILLING_INFO",
  "CAMPAIGN_PAUSED",
  "ADSET_PAUSED",
]);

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

function adSetHasIssue(adSet: ClientAdSet): boolean {
  if (metaEffectiveStatusHasDeliveryOrActionIssue(adSet.metaEffectiveStatus)) return true;
  return (adSet.ads ?? []).some(adHasIssue);
}

/** Entrega / acciones con problema (como en Ads Manager: errores en conjunto o anuncio). */
export function campaignHasDeliveryOrActionIssue(camp: ClientCampaign): boolean {
  if (camp.channel !== "Meta Ads" || !camp.metaSynced) return false;
  if (metaEffectiveStatusHasDeliveryOrActionIssue(camp.metaEffectiveStatus)) return true;
  return (camp.adSets ?? []).some(adSetHasIssue);
}

export function filterMetaCampaignsForView(
  campaigns: ClientCampaign[],
  options: { hideCompleted: boolean; onlyIssues: boolean },
  now = new Date(),
): ClientCampaign[] {
  return campaigns.filter((camp) => {
    if (camp.channel !== "Meta Ads" || !camp.metaSynced) return true;
    if (options.onlyIssues) return campaignHasDeliveryOrActionIssue(camp);
    if (options.hideCompleted && isMetaCampaignCompleted(camp, now)) return false;
    return true;
  });
}