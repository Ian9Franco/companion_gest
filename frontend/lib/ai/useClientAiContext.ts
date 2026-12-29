"use client";

import { useEffect, useMemo, useState } from "react";
import { useAppStore } from "@/lib/store";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { useClientMetaOverview } from "@/lib/meta/useClientMetaOverview";
import {
  computeWebMetaRoas,
  type MetaEntitySpendInput,
  type WebDailyInput,
} from "@/lib/meta/webMetaRoas";
import { fetchClientMetaStructureHistory } from "@/lib/meta/metaStructureChangesQuery";
import {
  CHANGE_KIND_META,
  ENTITY_LEVEL_LABEL,
  formatChangeDetails,
} from "@/lib/meta/changeFormat";
import type {
  AiClientNoteSnapshot,
  AiCompetitorSnapshot,
  AiMetaChangeSnapshot,
  AiPromptContextSections,
  AiTiendanubeSnapshot,
  AiTimeWindowId,
} from "@/lib/ai/clientPromptBuilder";
import {
  recomputeMetaForTimeWindow,
  resolveTimeWindowRange,
  sliceRowsForTimeWindow,
} from "@/lib/ai/aiPromptExtraContext";
import type { Client, TaskItem } from "@/lib/types";

type TiendanubeApiResponse = {
  connected?: boolean;
  storeName?: string | null;
  metrics?: {
    day: string;
    ordersCount: number;
    grossSales: number;
    shippingTotal: number;
    currency?: string;
  }[];
};

type CompetitorsApiResponse = {
  ok?: boolean;
  competitors?: AiCompetitorSnapshot[];
};

export interface AiContextChipMeta {
  key: keyof AiPromptContextSections;
  label: string;
  detail: string;
  available: boolean;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback abajo
  }
  try {
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

interface UseClientAiContextOptions {
  client: Client;
  clientTasks: TaskItem[];
  windowPreset: AiTimeWindowId;
  enabled: boolean;
}

/**
 * Reúne el contexto del cliente (Meta Ads, cambios de estructura, Tiendanube ROAS,
 * competidores, tareas y notas) solo cuando `enabled === true`.
 */
export function useClientAiContext({
  client,
  clientTasks,
  windowPreset,
  enabled,
}: UseClientAiContextOptions) {
  const { clientNotes } = useAppStore();

  const resolvedWindow = useMemo(
    () => resolveTimeWindowRange(windowPreset),
    [windowPreset],
  );
  const clientKey = client.id;
  const changesKey = `${client.id}:${resolvedWindow.structureRange}`;

  const [tiendanubeState, setTiendanubeState] = useState<{
    key: string | null;
    data: TiendanubeApiResponse | null;
  }>({ key: null, data: null });
  const [entitySpendState, setEntitySpendState] = useState<{
    key: string | null;
    rows: MetaEntitySpendInput[];
  }>({ key: null, rows: [] });
  const [competitorsState, setCompetitorsState] = useState<{
    key: string | null;
    items: AiCompetitorSnapshot[];
  }>({ key: null, items: [] });
  const [metaChangesState, setMetaChangesState] = useState<{
    key: string | null;
    items: AiMetaChangeSnapshot[];
  }>({ key: null, items: [] });

  const tiendanubeRaw = tiendanubeState.key === clientKey ? tiendanubeState.data : null;
  const tiendanubeLoading = enabled && tiendanubeState.key !== clientKey;
  const competitors = competitorsState.key === clientKey ? competitorsState.items : [];
  const competitorsLoading = enabled && competitorsState.key !== clientKey;
  const metaChanges = metaChangesState.key === changesKey ? metaChangesState.items : [];
  const metaChangesLoading = enabled && metaChangesState.key !== changesKey;

  const metaOverviewRaw = useClientMetaOverview(
    client.id,
    client.dossier,
    resolvedWindow.metaOverviewWindowDays,
  );
  const metaOverview = useMemo(
    () => recomputeMetaForTimeWindow(metaOverviewRaw, windowPreset),
    [metaOverviewRaw, windowPreset],
  );

  const notesForClient = useMemo<AiClientNoteSnapshot[]>(
    () =>
      clientNotes
        .filter((n) => n.clientId === client.id)
        .map((n) => ({
          body: n.body,
          authorName: n.authorName,
          pinned: n.pinned,
          createdAt: n.createdAt,
        })),
    [clientNotes, client.id],
  );

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    void fetch(`/api/clients/${encodeURIComponent(clientKey)}/tiendanube/metrics`, {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: TiendanubeApiResponse | null) => {
        if (!cancelled) setTiendanubeState({ key: clientKey, data: json });
      })
      .catch(() => {
        if (!cancelled) setTiendanubeState({ key: clientKey, data: null });
      });

    void fetch(`/api/clients/${encodeURIComponent(clientKey)}/competitors`, {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((json: CompetitorsApiResponse | null) => {
        if (!cancelled) {
          const items =
            json?.ok && Array.isArray(json.competitors) ? json.competitors : [];
          setCompetitorsState({ key: clientKey, items });
        }
      })
      .catch(() => {
        if (!cancelled) setCompetitorsState({ key: clientKey, items: [] });
      });

    return () => {
      cancelled = true;
    };
  }, [clientKey, enabled]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void fetchClientMetaStructureHistory(clientKey, {
      range: resolvedWindow.structureRange,
      limit: 20,
    })
      .then(({ rows }) => {
        if (cancelled) return;
        const mapped: AiMetaChangeSnapshot[] = rows.map((row) => ({
          syncDate: row.sync_date,
          entityLevel: ENTITY_LEVEL_LABEL[row.entity_level] ?? row.entity_level,
          entityName: row.entity_name,
          changeKind: CHANGE_KIND_META[row.change_kind]?.label ?? row.change_kind,
          detail: formatChangeDetails(row).join(" · "),
          actorName: row.actor_name,
        }));
        setMetaChangesState({ key: changesKey, items: mapped });
      })
      .catch(() => {
        if (!cancelled) setMetaChangesState({ key: changesKey, items: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [clientKey, changesKey, resolvedWindow.structureRange, enabled]);

  const scopedWebDaily = useMemo<WebDailyInput[]>(() => {
    if (!tiendanubeRaw?.connected) return [];
    const allWeb: WebDailyInput[] = (tiendanubeRaw.metrics ?? []).map((m) => ({
      day: m.day,
      ordersCount: Number(m.ordersCount ?? 0),
      grossSales: Number(m.grossSales ?? 0),
      shippingTotal: Number(m.shippingTotal ?? 0),
      currency: m.currency,
    }));
    return sliceRowsForTimeWindow(allWeb, windowPreset);
  }, [tiendanubeRaw, windowPreset]);

  const webDateBounds = useMemo(() => {
    if (scopedWebDaily.length === 0) return null;
    const days = scopedWebDaily.map((w) => w.day).sort();
    return { minDay: days[0], maxDay: days[days.length - 1] };
  }, [scopedWebDaily]);

  const spendKey = webDateBounds
    ? `${clientKey}:${webDateBounds.minDay}:${webDateBounds.maxDay}`
    : null;
  const entitySpendRows = useMemo(
    () => (spendKey && entitySpendState.key === spendKey ? entitySpendState.rows : []),
    [spendKey, entitySpendState],
  );

  useEffect(() => {
    if (!enabled || !webDateBounds || !spendKey || !isSupabaseConfigured()) {
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let cancelled = false;
    void (async () => {
      const { data } = await supabase
        .from("client_ad_entity_metrics_daily")
        .select("entity_id, metric_date, spend")
        .eq("client_id", clientKey)
        .eq("source", "meta")
        .eq("entity_level", "ad")
        .gte("metric_date", webDateBounds.minDay)
        .lte("metric_date", webDateBounds.maxDay);
      if (cancelled) return;
      setEntitySpendState({
        key: spendKey,
        rows: (data ?? []).map((r) => ({
          entity_id: String(r.entity_id),
          metric_date: String(r.metric_date),
          spend: Number(r.spend ?? 0),
        })),
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [clientKey, enabled, spendKey, webDateBounds]);

  const tiendanubeSnapshot = useMemo<AiTiendanubeSnapshot | null>(() => {
    if (!tiendanubeRaw?.connected) return null;
    const currency =
      scopedWebDaily[scopedWebDaily.length - 1]?.currency ||
      metaOverview.currency ||
      "ARS";

    const metaForRange = webDateBounds
      ? metaOverview.allRows.filter(
          (r) =>
            r.metric_date >= webDateBounds.minDay &&
            r.metric_date <= webDateBounds.maxDay,
        )
      : metaOverview.windowRows;

    const roas =
      scopedWebDaily.length > 0
        ? computeWebMetaRoas({
            webDaily: scopedWebDaily,
            metaDaily: metaForRange.length > 0 ? metaForRange : metaOverview.windowRows,
            campaigns: client.dossier?.activeCampaigns ?? [],
            entitySpendRows,
            excludeShipping: true,
          })
        : null;

    return {
      connected: true,
      storeName: tiendanubeRaw.storeName ?? null,
      currency,
      roas,
    };
  }, [
    tiendanubeRaw,
    scopedWebDaily,
    webDateBounds,
    metaOverview.allRows,
    metaOverview.windowRows,
    metaOverview.currency,
    client.dossier?.activeCampaigns,
    entitySpendRows,
  ]);

  const isLoadingContext =
    metaOverview.loading ||
    tiendanubeLoading ||
    competitorsLoading ||
    metaChangesLoading;

  const hasMetaData = metaOverview.hasLinks !== false && metaOverview.windowRows.length > 0;
  const hasTiendanubeData = Boolean(tiendanubeSnapshot?.roas);
  const realRoas = tiendanubeSnapshot?.roas?.realRoas ?? null;

  const contextChips = useMemo<AiContextChipMeta[]>(
    () => [
      {
        key: "meta",
        label: "Meta Ads",
        detail: metaOverview.loading
          ? "…"
          : hasMetaData
            ? `${metaOverview.windowRows.length}d${metaChanges.length > 0 ? ` · ${metaChanges.length} camb.` : ""}`
            : "sin datos",
        available: hasMetaData || Boolean(client.dossier?.activeCampaigns?.length),
      },
      {
        key: "tiendanube",
        label: "Tiendanube ROAS",
        detail: tiendanubeLoading
          ? "…"
          : hasTiendanubeData
            ? realRoas != null
              ? `${realRoas.toFixed(2)}x`
              : "conectada"
            : "sin tienda",
        available: hasTiendanubeData,
      },
      {
        key: "competitors",
        label: "Competidores",
        detail: competitorsLoading ? "…" : `${competitors.length}`,
        available: competitors.length > 0,
      },
      {
        key: "tasks",
        label: "Tareas",
        detail: `${clientTasks.length}`,
        available: clientTasks.length > 0,
      },
      {
        key: "notes",
        label: "Notas",
        detail: `${notesForClient.length}`,
        available: notesForClient.length > 0,
      },
      {
        key: "strategy",
        label: "Estrategia",
        detail: "dossier",
        available: true,
      },
    ],
    [
      client.dossier?.activeCampaigns?.length,
      clientTasks.length,
      competitors.length,
      competitorsLoading,
      hasMetaData,
      hasTiendanubeData,
      metaChanges.length,
      metaOverview.loading,
      metaOverview.windowRows.length,
      notesForClient.length,
      realRoas,
      tiendanubeLoading,
    ],
  );

  return {
    metaOverview,
    metaChanges,
    tiendanubeSnapshot,
    competitors,
    notesForClient,
    isLoadingContext,
    contextChips,
  };
}
