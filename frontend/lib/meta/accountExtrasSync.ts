import type { SupabaseClient } from "@supabase/supabase-js";
import {
  fetchAccountPlacementInsights,
  type MetaAccountMetaRow,
} from "@/lib/meta/accountGraph";
import {
  alertsFromAccountHealth,
  alertsFromActiveCampaignSpend,
  alertsFromCreativeFatigue,
  alertsFromIssueAds,
  type MetaAccountHealthSnapshot,
  type MetaAlertItem,
} from "@/lib/meta/healthAlerts";
import { normalizePlacementInsights } from "@/lib/meta/placementBreakdown";
import type { MetaAdRow, MetaEntityInsightRow } from "@/lib/meta/structureGraph";
import type { AdAccountLink } from "@/lib/meta/sync";
import type { ClientCampaign, ClientDossier } from "@/lib/types";
import { MetaApiError } from "@/lib/meta/graph";
import { isMetaRateLimitError } from "@/lib/meta/tokens";

const PLACEMENT_MIN_INTERVAL_MS = 24 * 60 * 60 * 1000;

export function metaHealthFromRow(row: MetaAccountMetaRow): MetaAccountHealthSnapshot {
  return {
    account_status: row.account_status,
    disable_reason: row.disable_reason,
    balance: row.balance,
    amount_spent: row.amount_spent,
    spend_cap: row.spend_cap,
    currency: row.currency,
    synced_at: new Date().toISOString(),
  };
}

export function buildMetaAlerts(params: {
  health: MetaAccountHealthSnapshot;
  alertAds: MetaAdRow[];
  dossierCampaigns: ClientCampaign[];
  adInsightRows: MetaEntityInsightRow[];
  adNames: Map<string, string>;
}): MetaAlertItem[] {
  const combined = [
    ...alertsFromAccountHealth(params.health),
    ...alertsFromIssueAds(
      params.alertAds.map((a) => ({
        id: a.id,
        name: a.name,
        effective_status: a.effective_status,
        creative: a.creative,
      })),
    ),
    ...alertsFromActiveCampaignSpend(params.dossierCampaigns),
    ...alertsFromCreativeFatigue(params.adInsightRows, params.adNames),
  ];
  const byId = new Map<string, MetaAlertItem>();
  for (const a of combined) byId.set(a.id, a);
  return [...byId.values()];
}

function placementStale(link: AdAccountLink): boolean {
  const ts = link.placement_synced_at;
  if (!ts) return true;
  const age = Date.now() - new Date(ts).getTime();
  return !Number.isFinite(age) || age >= PLACEMENT_MIN_INTERVAL_MS;
}

export async function persistMetaAccountExtras(
  admin: SupabaseClient,
  link: AdAccountLink,
  accountMeta: MetaAccountMetaRow,
  options: {
    since7: string;
    until7: string;
    alertAds: MetaAdRow[];
    adInsightRows: MetaEntityInsightRow[];
    nextDossier: ClientDossier;
    adNames: Map<string, string>;
  },
): Promise<{ placementSyncedAt: string | null }> {
  const health = metaHealthFromRow(accountMeta);

  const alerts = buildMetaAlerts({
    health,
    alertAds: options.alertAds,
    dossierCampaigns: options.nextDossier.activeCampaigns ?? [],
    adInsightRows: options.adInsightRows,
    adNames: options.adNames,
  });

  let placement_insights = link.placement_insights;
  let placement_synced_at = link.placement_synced_at;

  if (placementStale(link)) {
    let placementFetchOk = false;
    try {
      const raw = await fetchAccountPlacementInsights(
        link.external_account_id,
        options.since7,
        options.until7,
      );
      placement_insights = normalizePlacementInsights(raw ?? []);
      placement_synced_at = new Date().toISOString();
      placementFetchOk = true;
    } catch (e) {
      const err = e as MetaApiError | Error;
      const code = e instanceof MetaApiError ? e.code : undefined;
      if (isMetaRateLimitError(code, err.message)) {
        console.warn("[meta-sync] placement insights skipped (rate limit)", link.id);
      } else {
        console.warn("[meta-sync] placement insights skipped", err.message);
      }
    }
    if (placementFetchOk && !placement_synced_at) {
      placement_synced_at = new Date().toISOString();
    }
  }

  const syncedAt = placement_synced_at ?? null;
  await admin
    .from("client_ad_account_links")
    .update({
      account_health: health,
      meta_alerts: alerts,
      placement_insights: placement_insights ?? [],
      placement_synced_at: syncedAt,
      updated_at: new Date().toISOString(),
    })
    .eq("id", link.id);

  return { placementSyncedAt: syncedAt };
}