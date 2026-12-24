"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { META_SYNCED_EVENT, readMetaCache, writeMetaCache } from "@/lib/meta/metaCache";
import { parseActionsSummary } from "@/lib/meta/graph";
import {
  computeBudgetPacing,
  parseMarketingBudgetFromDossier,
  type BudgetPacingSummary,
} from "@/lib/meta/budgetPacing";
import {
  aggregateAccountMetricRows,
  buildPeriodDelta,
  costPerResult,
  type PeriodDelta,
} from "@/lib/meta/metricsCompare";
import {
  healthSeverityFromStatus,
  type MetaAccountHealthSnapshot,
  type MetaAlertItem,
} from "@/lib/meta/healthAlerts";
import type { ClientDossier } from "@/lib/types";

type MetaActionRow = { action_type: string; value: string };

export type ResultKpiKey = "purchases" | "messages" | "leads";

export type ResultBreakdownItem = {
  key: ResultKpiKey;
  label: string;
  shortLabel: string;
  unit: string;
  costLabel: string;
  total: number;
  cpa: number | null;
  pctChange: number | null;
  accent: string;
};

export type MetaDailyOverviewRow = {
  metric_date: string;
  spend: number;
  currency: string;
  impressions: number;
  reach: number | null;
  clicks: number;
  ctr: number | null;
  cpc: number | null;
  results: number | null;
  purchases: number;
  messages: number;
  leads: number;
  frequency: number | null;
  roas: number | null;
  purchase_value: number | null;
};

type CachedOverview = {
  hasLinks: boolean;
  rows: MetaDailyOverviewRow[];
  changesByDate: Record<string, number>;
  alertsCount: number;
  hasCriticalAlert: boolean;
  worstHealth: "ok" | "warn" | "bad";
};

export interface ClientMetaOverviewData {
  loading: boolean;
  hasLinks: boolean | null;
  loadIssue: string | null;
  currency: string;
  allRows: MetaDailyOverviewRow[];
  /** Ventana seleccionada (ej. últimos 7 o 30 días CON datos, consistente con comparativa). */
  windowRows: MetaDailyOverviewRow[];
  /** Ventana inmediatamente anterior del mismo tamaño. */
  prevWindowRows: MetaDailyOverviewRow[];
  totals: {
    spend: number;
    impressions: number;
    reach: number;
    clicks: number;
    results: number;
    purchases: number;
    messages: number;
    leads: number;
    ctr: number;
    cpc: number;
    cpa: number | null;
    roas: number | null;
    purchaseValue: number;
  };
  deltas: {
    spend: PeriodDelta;
    results: PeriodDelta;
    purchases: PeriodDelta;
    messages: PeriodDelta;
    leads: PeriodDelta;
    cpa: PeriodDelta;
    roas: PeriodDelta;
    ctr: PeriodDelta;
    clicks: PeriodDelta;
    impressions: PeriodDelta;
  };
  /** Desglose explícito de resultados con volumen > 0 en la ventana (Compras, Mensajes, Leads). */
  resultBreakdown: ResultBreakdownItem[];
  pacing: BudgetPacingSummary | null;
  changesByDate: Record<string, number>;
  alertsCount: number;
  hasCriticalAlert: boolean;
  worstHealth: "ok" | "warn" | "bad";
}

export function useClientMetaOverview(
  clientId: string,
  dossier: ClientDossier,
  windowDays: 7 | 30,
): ClientMetaOverviewData {
  const [loading, setLoading] = useState(true);
  const [hasLinks, setHasLinks] = useState<boolean | null>(null);
  const [loadIssue, setLoadIssue] = useState<string | null>(null);
  const [allRows, setAllRows] = useState<MetaDailyOverviewRow[]>([]);
  const [changesByDate, setChangesByDate] = useState<Record<string, number>>({});
  const [alertsCount, setAlertsCount] = useState(0);
  const [hasCriticalAlert, setHasCriticalAlert] = useState(false);
  const [worstHealth, setWorstHealth] = useState<"ok" | "warn" | "bad">("ok");

  const load = useCallback(
    async (forceRefresh = false) => {
      setLoadIssue(null);
      const cacheKey = `overview-v2:${clientId}`;
      if (!forceRefresh) {
        const cached = readMetaCache<CachedOverview>(cacheKey);
        if (cached) {
          setHasLinks(cached.hasLinks);
          setAllRows(cached.rows);
          setChangesByDate(cached.changesByDate);
          setAlertsCount(cached.alertsCount);
          setHasCriticalAlert(cached.hasCriticalAlert);
          setWorstHealth(cached.worstHealth);
          setLoading(false);
          return;
        }
      }

      if (!isSupabaseConfigured()) {
        setHasLinks(false);
        setAllRows([]);
        setLoading(false);
        setLoadIssue("Meta no configurado en este entorno.");
        return;
      }
      const supabase = getSupabaseClient();
      if (!supabase) {
        setHasLinks(false);
        setAllRows([]);
        setLoading(false);
        setLoadIssue("Sin conexión a Supabase.");
        return;
      }

      setLoading(true);
      try {
        // Traemos 65 días para cubrir 30d + 30d anterior + MTD del mes actual.
        const since = new Date();
        since.setUTCDate(since.getUTCDate() - 65);
        const sinceStr = since.toISOString().slice(0, 10);

        const { data: links, error: linksError } = await supabase
          .from("client_ad_account_links")
          .select("id, account_health, meta_alerts")
          .eq("client_id", clientId)
          .eq("source", "meta")
          .eq("active", true);

        if (linksError) {
          console.error(linksError);
          setHasLinks(false);
          setAllRows([]);
          setLoadIssue("Sin datos de Meta Ads (no se pudo consultar vínculos).");
          return;
        }

        const activeLinks = links ?? [];
        if (!activeLinks.length) {
          setHasLinks(false);
          setAllRows([]);
          setChangesByDate({});
          setAlertsCount(0);
          setHasCriticalAlert(false);
          setWorstHealth("ok");
          writeMetaCache<CachedOverview>(cacheKey, {
            hasLinks: false,
            rows: [],
            changesByDate: {},
            alertsCount: 0,
            hasCriticalAlert: false,
            worstHealth: "ok",
          });
          return;
        }

        const statuses = activeLinks.map(
          (l) => (l.account_health as MetaAccountHealthSnapshot | null)?.account_status,
        );
        const nextWorstHealth = statuses.some((s) => healthSeverityFromStatus(s) === "bad")
          ? "bad"
          : statuses.some((s) => healthSeverityFromStatus(s) === "warn")
            ? "warn"
            : "ok";
        const alerts = activeLinks.flatMap((l) => (l.meta_alerts as MetaAlertItem[] | null) ?? []);
        const nextAlertsCount = alerts.length;
        const nextHasCritical = alerts.some((a) => a.severity === "critical");

        const [{ data: metrics, error }, { data: changeRows }] = await Promise.all([
          supabase
            .from("client_ad_metrics_daily")
            .select(
              "metric_date,spend,currency,impressions,reach,clicks,ctr,cpc,results,actions,frequency,roas,purchase_value",
            )
            .eq("client_id", clientId)
            .eq("source", "meta")
            .gte("metric_date", sinceStr)
            .order("metric_date", { ascending: true }),
          supabase
            .from("client_ad_structure_changes")
            .select("sync_date")
            .eq("client_id", clientId)
            .eq("source", "meta")
            .gte("sync_date", sinceStr),
        ]);

        const nextChanges: Record<string, number> = {};
        for (const c of changeRows ?? []) {
          const key = String(c.sync_date ?? "");
          if (key) nextChanges[key] = (nextChanges[key] ?? 0) + 1;
        }

        if (error) {
          console.error(error);
          setHasLinks(true);
          setAllRows([]);
          setChangesByDate({});
          setLoadIssue("Sin datos de Meta Ads (métricas no disponibles).");
          return;
        }

        const byDate = new Map<string, MetaDailyOverviewRow>();
        for (const m of metrics ?? []) {
          const key = String(m.metric_date);
          const prev = byDate.get(key);
          const spend = Number(m.spend ?? 0);
          const impressions = Number(m.impressions ?? 0);
          const clicks = Number(m.clicks ?? 0);
          const results = Number(m.results ?? 0);
          const parsedActions = parseActionsSummary(
            (m.actions as MetaActionRow[] | null) ?? undefined,
          );

          if (!prev) {
            byDate.set(key, {
              metric_date: key,
              spend,
              currency: String(m.currency || "ARS"),
              impressions,
              reach: m.reach != null ? Number(m.reach) : null,
              clicks,
              ctr: m.ctr != null ? Number(m.ctr) : null,
              cpc: m.cpc != null ? Number(m.cpc) : null,
              results,
              purchases: parsedActions.purchases,
              messages: parsedActions.messages,
              leads: parsedActions.leads,
              frequency: m.frequency != null ? Number(m.frequency) : null,
              roas: m.roas != null ? Number(m.roas) : null,
              purchase_value: m.purchase_value != null ? Number(m.purchase_value) : null,
            });
          } else {
            prev.spend += spend;
            prev.impressions += impressions;
            prev.clicks += clicks;
            prev.results = (prev.results ?? 0) + results;
            prev.purchases += parsedActions.purchases;
            prev.messages += parsedActions.messages;
            prev.leads += parsedActions.leads;
            if (m.reach != null) prev.reach = (prev.reach ?? 0) + Number(m.reach);
          }
        }

        const merged = [...byDate.values()].sort((a, b) =>
          a.metric_date.localeCompare(b.metric_date),
        );
        for (const row of merged) {
          row.ctr = row.impressions > 0 ? (row.clicks / row.impressions) * 100 : row.ctr;
          row.cpc = row.clicks > 0 ? row.spend / row.clicks : row.cpc;
        }

        setHasLinks(true);
        setAllRows(merged);
        setChangesByDate(nextChanges);
        setAlertsCount(nextAlertsCount);
        setHasCriticalAlert(nextHasCritical);
        setWorstHealth(nextWorstHealth);

        writeMetaCache<CachedOverview>(cacheKey, {
          hasLinks: true,
          rows: merged,
          changesByDate: nextChanges,
          alertsCount: nextAlertsCount,
          hasCriticalAlert: nextHasCritical,
          worstHealth: nextWorstHealth,
        });
      } catch (e) {
        console.error(e);
        setHasLinks(false);
        setAllRows([]);
        setLoadIssue("Sin datos de Meta Ads.");
      } finally {
        setLoading(false);
      }
    },
    [clientId],
  );

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
    const onSynced = (e: Event) => {
      const detail = (e as CustomEvent<{ clientId?: string }>).detail;
      if (!detail?.clientId || detail.clientId === clientId) {
        void load(true);
      }
    };
    window.addEventListener(META_SYNCED_EVENT, onSynced);
    return () => window.removeEventListener(META_SYNCED_EVENT, onSynced);
  }, [load, clientId]);

  const windowRows = useMemo(() => allRows.slice(-windowDays), [allRows, windowDays]);
  const prevWindowRows = useMemo(
    () => allRows.slice(-(windowDays * 2), -windowDays),
    [allRows, windowDays],
  );
  const currency =
    windowRows[windowRows.length - 1]?.currency ?? allRows[allRows.length - 1]?.currency ?? "ARS";

  const totals = useMemo(() => {
    const agg = aggregateAccountMetricRows(windowRows);
    const reach = windowRows.reduce((s, r) => s + (r.reach ?? 0), 0);
    const purchases = windowRows.reduce((s, r) => s + r.purchases, 0);
    const messages = windowRows.reduce((s, r) => s + r.messages, 0);
    const leads = windowRows.reduce((s, r) => s + r.leads, 0);
    const cpc = agg.clicks > 0 ? agg.spend / agg.clicks : 0;
    const cpa = costPerResult(agg.spend, agg.results);
    return {
      spend: agg.spend,
      impressions: agg.impressions,
      reach,
      clicks: agg.clicks,
      results: agg.results,
      purchases,
      messages,
      leads,
      ctr: agg.ctr,
      cpc,
      cpa,
      roas: agg.roas,
      purchaseValue: agg.purchaseValue,
    };
  }, [windowRows]);

  const deltas = useMemo(() => {
    const cur = aggregateAccountMetricRows(windowRows);
    const prev = aggregateAccountMetricRows(prevWindowRows);
    const curPurchases = windowRows.reduce((s, r) => s + r.purchases, 0);
    const prevPurchases = prevWindowRows.reduce((s, r) => s + r.purchases, 0);
    const curMessages = windowRows.reduce((s, r) => s + r.messages, 0);
    const prevMessages = prevWindowRows.reduce((s, r) => s + r.messages, 0);
    const curLeads = windowRows.reduce((s, r) => s + r.leads, 0);
    const prevLeads = prevWindowRows.reduce((s, r) => s + r.leads, 0);
    const curCpa = costPerResult(cur.spend, cur.results);
    const prevCpa = costPerResult(prev.spend, prev.results);
    return {
      spend: buildPeriodDelta(cur.spend, prev.spend),
      results: buildPeriodDelta(cur.results, prev.results),
      purchases: buildPeriodDelta(curPurchases, prevPurchases),
      messages: buildPeriodDelta(curMessages, prevMessages),
      leads: buildPeriodDelta(curLeads, prevLeads),
      cpa: buildPeriodDelta(curCpa ?? 0, prevCpa ?? 0),
      roas: buildPeriodDelta(cur.roas ?? 0, prev.roas ?? 0),
      ctr: buildPeriodDelta(cur.ctr, prev.ctr),
      clicks: buildPeriodDelta(cur.clicks, prev.clicks),
      impressions: buildPeriodDelta(cur.impressions, prev.impressions),
    };
  }, [windowRows, prevWindowRows]);

  const resultBreakdown = useMemo((): ResultBreakdownItem[] => {
    const items: ResultBreakdownItem[] = [
      {
        key: "purchases",
        label: "Compras",
        shortLabel: "Compras",
        unit: "compras",
        costLabel: "Costo / compra",
        total: totals.purchases,
        cpa: costPerResult(totals.spend, totals.purchases),
        pctChange: deltas.purchases.pctChange,
        accent: "#22C55E",
      },
      {
        key: "messages",
        label: "Mensajes",
        shortLabel: "Mensajes",
        unit: "msj.",
        costLabel: "Costo / msj.",
        total: totals.messages,
        cpa: costPerResult(totals.spend, totals.messages),
        pctChange: deltas.messages.pctChange,
        accent: "#8B5CF6",
      },
      {
        key: "leads",
        label: "Formularios / Leads",
        shortLabel: "Leads",
        unit: "leads",
        costLabel: "CPL",
        total: totals.leads,
        cpa: costPerResult(totals.spend, totals.leads),
        pctChange: deltas.leads.pctChange,
        accent: "#F59E0B",
      },
    ];
    return items.filter((item) => item.total > 0).sort((a, b) => b.total - a.total);
  }, [totals, deltas]);

  const pacing = useMemo((): BudgetPacingSummary | null => {
    const budget = parseMarketingBudgetFromDossier(dossier);
    if (!budget) return null;
    const now = new Date();
    const monthPrefix = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const mtd = allRows.filter((r) => r.metric_date.startsWith(monthPrefix));
    const mtdSpend = mtd.reduce((s, r) => s + r.spend, 0);
    const spendCurrency = mtd[0]?.currency ?? currency ?? budget.currency;
    return computeBudgetPacing(budget, mtdSpend, spendCurrency, now);
  }, [dossier, allRows, currency]);

  return {
    loading,
    hasLinks,
    loadIssue,
    currency,
    allRows,
    windowRows,
    prevWindowRows,
    totals,
    deltas,
    resultBreakdown,
    pacing,
    changesByDate,
    alertsCount,
    hasCriticalAlert,
    worstHealth,
  };
}
