"use client";

import React, { useMemo } from "react";
import type { Client } from "@/lib/types";
import { resolveMetaEntityParents } from "@/lib/meta/resolveEntityParents";
import type { MetaStructureChangeRow } from "@/lib/meta/changeFormat";
import { MetaAdsManagerLinkButton } from "./MetaAdsManagerLinkButton";

export function useMetaAdsLinkContext(
  clients: Client[],
  clientId: string,
  row: Pick<MetaStructureChangeRow, "entity_level" | "external_id" | "ad_account_id">,
) {
  return useMemo(() => {
    const client = clients.find((c) => c.id === clientId);
    const integrations = client?.dossier?.integrations;
    const adAccountId = row.ad_account_id ?? integrations?.adAccountId;
    const businessId = integrations?.businessId;
    const parents = resolveMetaEntityParents(
      client?.dossier?.activeCampaigns,
      row.entity_level,
      row.external_id,
    );
    return {
      client,
      adAccountId,
      businessId,
      parents,
    };
  }, [clients, clientId, row.entity_level, row.external_id, row.ad_account_id]);
}

export function MetaChangeAdsManagerButton({
  clients,
  clientId,
  row,
}: {
  clients: Client[];
  clientId: string;
  row: Pick<MetaStructureChangeRow, "entity_level" | "external_id" | "ad_account_id">;
}) {
  const { adAccountId, businessId, parents } = useMetaAdsLinkContext(clients, clientId, row);
  return (
    <MetaAdsManagerLinkButton
      compact
      adAccountId={adAccountId}
      businessId={businessId}
      entityLevel={row.entity_level}
      entityId={row.external_id}
      campaignId={parents.campaignId}
      adsetId={parents.adsetId}
    />
  );
}