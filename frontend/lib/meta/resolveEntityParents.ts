import type { ClientCampaign } from "@/lib/types";
import type { MetaAdsManagerEntityLevel } from "@/lib/meta/adsManagerUrl";

export type MetaEntityParentIds = {
  campaignId?: string;
  adsetId?: string;
};

/**
 * Walks synced campaign trees to find parent campaign/ad set external ids for an entity.
 */
export function resolveMetaEntityParents(
  campaigns: ClientCampaign[] | undefined,
  entityLevel: MetaAdsManagerEntityLevel,
  externalId: string,
): MetaEntityParentIds {
  if (!campaigns?.length || !externalId) return {};

  for (const camp of campaigns) {
    const campaignExt = camp.externalId;
    if (entityLevel === "campaign" && campaignExt === externalId) {
      return {};
    }

    for (const adSet of camp.adSets ?? []) {
      const adsetExt = adSet.externalId;
      if (entityLevel === "adset" && adsetExt === externalId) {
        return campaignExt ? { campaignId: campaignExt } : {};
      }

      for (const ad of adSet.ads ?? []) {
        if (entityLevel === "ad" && ad.externalId === externalId) {
          const out: MetaEntityParentIds = {};
          if (campaignExt) out.campaignId = campaignExt;
          if (adsetExt) out.adsetId = adsetExt;
          return out;
        }
      }
    }
  }

  return {};
}