"use client";

import React from "react";
import { ExternalLink } from "lucide-react";
import {
  buildMetaAdsManagerUrl,
  type MetaAdsManagerEntityLevel,
} from "@/lib/meta/adsManagerUrl";

type MetaAdsManagerLinkButtonProps = {
  adAccountId?: string | null;
  businessId?: string | null;
  entityLevel: MetaAdsManagerEntityLevel;
  entityId: string;
  campaignId?: string | null;
  adsetId?: string | null;
  compact?: boolean;
  className?: string;
};

export function MetaAdsManagerLinkButton({
  adAccountId,
  businessId,
  entityLevel,
  entityId,
  campaignId,
  adsetId,
  compact,
  className = "",
}: MetaAdsManagerLinkButtonProps) {
  const href = buildMetaAdsManagerUrl({
    adAccountId,
    businessId,
    entityLevel,
    entityId,
    campaignId,
    adsetId,
  });

  if (!href) return null;

  const title =
    entityLevel === "campaign"
      ? "Ver campaña en Meta Ads Manager"
      : entityLevel === "adset"
        ? "Ver conjunto en Meta Ads Manager"
        : "Ver anuncio en Meta Ads Manager";

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={title}
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex items-center justify-center text-[#3B82F6] hover:opacity-80 shrink-0 ${compact ? "" : "gap-1 text-[11px] font-bold"} ${className}`}
    >
      <ExternalLink className={compact ? "w-3.5 h-3.5" : "w-3 h-3"} />
      {!compact && <span>Ver en Meta</span>}
    </a>
  );
}