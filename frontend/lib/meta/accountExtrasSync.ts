import { randomUUID } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  fetchAccountPlacementInsights,
  fetchAccountRecommendations,
  type MetaAccountMetaRow,
  type MetaAccountRecommendationRow,
} from "@/lib/meta/accountGraph";
import {
  alertsFromAccountHealth,
  alertsFromActiveCampaignSpend,
  alertsFromCreativeFatigue,
  alertsFromIssueAds,
  alertsFromRecommendations,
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
  recommendations?: MetaAccountRecommendationRow[];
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
    ...alertsFromRecommendations(params.recommendations ?? []),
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
    /** Si el sync detectó una anomalía de desactivaciones masivas u otra alerta grave. */
    extraAlerts?: MetaAlertItem[];
    clientName?: string;
  },
): Promise<{ placementSyncedAt: string | null }> {
  const health = metaHealthFromRow(accountMeta);

  let recommendations: MetaAccountRecommendationRow[] = [];
  try {
    recommendations = await fetchAccountRecommendations(link.external_account_id);
  } catch (e) {
    const err = e as MetaApiError | Error;
    const code = e instanceof MetaApiError ? e.code : undefined;
    if (isMetaRateLimitError(code, err.message)) {
      console.warn("[meta-sync] recommendations skipped (rate limit)", link.id);
    } else {
      console.warn("[meta-sync] recommendations skipped", err.message);
    }
  }

  const baseAlerts = buildMetaAlerts({
    health,
    alertAds: options.alertAds,
    dossierCampaigns: options.nextDossier.activeCampaigns ?? [],
    adInsightRows: options.adInsightRows,
    adNames: options.adNames,
    recommendations,
  });
  const alertsById = new Map<string, MetaAlertItem>();
  for (const a of [...baseAlerts, ...(options.extraAlerts ?? [])]) {
    alertsById.set(a.id, a);
  }
  const alerts = [...alertsById.values()];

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
  const { data: prevRow } = await admin
    .from("client_ad_account_links")
    .select("meta_alerts")
    .eq("id", link.id)
    .maybeSingle();
  const prevAlertIds = new Set(
    Array.isArray(prevRow?.meta_alerts)
      ? (prevRow.meta_alerts as MetaAlertItem[]).map((a) => a?.id).filter(Boolean)
      : [],
  );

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

  // Notificar (push / Dynamic Island) si aparecieron alertas críticas nuevas para clientes priorizados.
  const newCritical = alerts.filter(
    (a) => a.severity === "critical" && !prevAlertIds.has(a.id),
  );
  if (newCritical.length > 0 && link.client_id && link.flavor_id) {
    try {
      const { data: subscribers } = await admin
        .from("user_client_priorities")
        .select("user_id")
        .eq("client_id", link.client_id)
        .eq("flavor_id", link.flavor_id);

      if (subscribers && subscribers.length > 0) {
        const label = options.clientName ?? "Cliente";
        const first = newCritical[0];
        const title =
          newCritical.length === 1
            ? `Alerta Meta · ${label}`
            : `${newCritical.length} alertas críticas Meta · ${label}`;
        const body =
          newCritical.length === 1
            ? `${first.title}${first.detail ? ` — ${first.detail}` : ""}`
            : newCritical.map((a) => a.title).join(" · ");

        const notifRows = subscribers.map((sub) => ({
          id: randomUUID(),
          flavor_id: link.flavor_id,
          recipient_id: String(sub.user_id),
          kind: "alert",
          title,
          body,
          link_href: `/clients/${link.client_id}`,
        }));
        const { error: notifErr } = await admin.from("notifications").insert(notifRows);
        if (notifErr) {
          console.warn("[meta-sync] critical alert notification failed:", notifErr.message);
        }
      }
    } catch (e) {
      console.warn(
        "[meta-sync] critical alert notification skipped:",
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  return { placementSyncedAt: syncedAt };
}