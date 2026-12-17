export type MetaAdsManagerEntityLevel = "campaign" | "adset" | "ad";

export type MetaAdsManagerLinkParams = {
  adAccountId?: string | null;
  businessId?: string | null;
  entityLevel: MetaAdsManagerEntityLevel;
  entityId: string;
  campaignId?: string | null;
  adsetId?: string | null;
};

const ADS_MANAGER_BASE = "https://adsmanager.facebook.com/adsmanager/manage";

/** Strips `act_` prefix and any non-digit characters for the `act=` query param. */
export function normalizeMetaAdAccountId(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withoutPrefix = trimmed.replace(/^act_/i, "");
  const digits = withoutPrefix.replace(/\D/g, "");
  return digits.length > 0 ? digits : null;
}

function appendParam(params: URLSearchParams, key: string, value?: string | null) {
  if (!value?.trim()) return;
  params.set(key, value.trim());
}

/**
 * Builds a Meta Ads Manager deep link for campaign, ad set, or ad level.
 * Returns null when act or entity id is missing (caller should hide the external button).
 */
export function buildMetaAdsManagerUrl(input: MetaAdsManagerLinkParams): string | null {
  const act = normalizeMetaAdAccountId(input.adAccountId);
  const entityId = input.entityId?.trim();
  if (!act || !entityId) return null;

  const params = new URLSearchParams();
  params.set("act", act);
  appendParam(params, "business_id", input.businessId);

  const level = input.entityLevel;
  if (level === "campaign") {
    params.set("selected_campaign_ids", entityId);
    return `${ADS_MANAGER_BASE}/campaigns?${params.toString()}`;
  }
  if (level === "adset") {
    params.set("selected_adset_ids", entityId);
    appendParam(params, "selected_campaign_ids", input.campaignId);
    return `${ADS_MANAGER_BASE}/adsets?${params.toString()}`;
  }
  params.set("selected_ad_ids", entityId);
  appendParam(params, "selected_campaign_ids", input.campaignId);
  appendParam(params, "selected_adset_ids", input.adsetId);
  return `${ADS_MANAGER_BASE}/ads?${params.toString()}`;
}

/** Opens the linked ad account at the campaigns view in Ads Manager. */
export function buildMetaAdAccountCampaignsUrl(adAccountId?: string | null): string | null {
  const act = normalizeMetaAdAccountId(adAccountId);
  if (!act) return null;
  return `${ADS_MANAGER_BASE}/campaigns?act=${act}`;
}