"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, Loader2, Megaphone } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { META_SYNCED_EVENT, readMetaCache, writeMetaCache } from "@/lib/meta/metaCache";

type MetricRow = {
  metric_date: string;
  spend: number;
  currency: string;
  impressions: number;
  reach: number | null;
  clicks: number;
  ctr: number | null;
  cpc: number | null;
  results: number | null;
};

function formatMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString("es-AR")}`;
  }
}

function formatNum(n: number) {
  return n.toLocaleString("es-AR");
}

interface ClientMetaAdsMetricsPanelProps {
  clientId: string;
}

export function ClientMetaAdsMetricsPanel({ clientId }: ClientMetaAdsMetricsPanelProps) {
  const [windowDays, setWindowDays] = useState<7 | 30>(7);
  const [rows, setRows] = useState<MetricRow[]>([]);
  const [hasLinks, setHasLinks] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadIssue, setLoadIssue] = useState<string | null>(null);

  const load = useCallback(async (forceRefresh = false) => {
    setLoadIssue(null);
    const cacheKey = `metrics:${clientId}:${windowDays}`;
    if (!forceRefresh) {
      const cached = readMetaCache<{ hasLinks: boolean; rows: MetricRow[] }>(cacheKey);
      if (cached) {
        setHasLinks(cached.hasLinks);
        setRows(cached.rows);
        setLoading(false);
        return;
      }
    }
    if (!isSupabaseConfigured()) {
      setHasLinks(false);
      setRows([]);
      setLoading(false);
      setLoadIssue("Meta no configurado en este entorno.");
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase) {
      setHasLinks(false);
      setRows([]);
      setLoading(false);
      setLoadIssue("Sin conexión a Supabase.");
      return;
    }

    setLoading(true);
    try {
    const since = new Date();
    since.setUTCDate(since.getUTCDate() - (windowDays - 1));
    const sinceStr = since.toISOString().slice(0, 10);

    const { data: links, error: linksError } = await supabase
      .from("client_ad_account_links")
      .select("id")
      .eq("client_id", clientId)
      .eq("source", "meta")
      .eq("active", true);

    if (linksError) {
      console.error(linksError);
      setHasLinks(false);
      setRows([]);
      setLoadIssue("Sin datos de Meta Ads (no se pudo consultar vínculos).");
      return;
    }

    setHasLinks((links?.length ?? 0) > 0);
    if (!links?.length) {
      setRows([]);
      writeMetaCache(cacheKey, { hasLinks: false, rows: [] });
      return;
    }

    const { data: metrics, error } = await supabase
      .from("client_ad_metrics_daily")
      .select(
        "metric_date,spend,currency,impressions,reach,clicks,ctr,cpc,results",
      )
      .eq("client_id", clientId)
      .eq("source", "meta")
      .gte("metric_date", sinceStr)
      .order("metric_date", { ascending: true });

    if (error) {
      console.error(error);
      setRows([]);
      setLoadIssue("Sin datos de Meta Ads (métricas no disponibles).");
    } else {
      const byDate = new Map<string, MetricRow>();
      for (const m of metrics ?? []) {
        const key = m.metric_date as string;
        const prev = byDate.get(key);
        const spend = Number(m.spend ?? 0);
        const impressions = Number(m.impressions ?? 0);
        const clicks = Number(m.clicks ?? 0);
        const results = Number(m.results ?? 0);
        if (!prev) {
          byDate.set(key, {
            metric_date: key,
            spend,
            currency: String(m.currency || "USD"),
            impressions,
            reach: m.reach != null ? Number(m.reach) : null,
            clicks,
            ctr: m.ctr != null ? Number(m.ctr) : null,
            cpc: m.cpc != null ? Number(m.cpc) : null,
            results,
          });
        } else {
          prev.spend += spend;
          prev.impressions += impressions;
          prev.clicks += clicks;
          prev.results = (prev.results ?? 0) + results;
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
      setRows(merged);
      writeMetaCache(cacheKey, { hasLinks: true, rows: merged });
    }
    } catch (e) {
      console.error(e);
      setHasLinks(false);
      setRows([]);
      setLoadIssue("Sin datos de Meta Ads.");
    } finally {
      setLoading(false);
    }
  }, [clientId, windowDays]);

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

  const totals = useMemo(() => {
    const currency = rows[0]?.currency ?? "USD";
    return rows.reduce(
      (acc, r) => ({
        currency,
        spend: acc.spend + r.spend,
        impressions: acc.impressions + r.impressions,
        reach: acc.reach + (r.reach ?? 0),
        clicks: acc.clicks + r.clicks,
        results: acc.results + (r.results ?? 0),
      }),
      { currency, spend: 0, impressions: 0, reach: 0, clicks: 0, results: 0 },
    );
  }, [rows]);

  const maxSpend = Math.max(1, ...rows.map((r) => r.spend));

  const avgCtr = totals.impressions > 0 ? (totals.clicks / totals.impressions) * 100 : 0;
  const avgCpc = totals.clicks > 0 ? totals.spend / totals.clicks : 0;

  if (loading) {
    return (
      <div className="rounded-[24px] ui-panel p-5 text-xs text-[#9A968E] flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Cargando métricas Meta…
      </div>
    );
  }

  if (hasLinks === false) {
    return (
      <div className="rounded-[24px] ui-panel p-5 space-y-2">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] flex items-center gap-1.5">
          <Megaphone className="w-3.5 h-3.5 text-[var(--ui-accent-ink)]" />
          Meta Ads (automático)
        </h2>
        <p className="text-xs text-[#9A968E] leading-relaxed">
          {loadIssue ??
            "Todavía no hay una cuenta publicitaria vinculada a este cliente. Un administrador del equipo puede vincular una cuenta Meta en la sección de administración más abajo (o en Integraciones). Los datos se actualizan una vez por día desde el Business Portfolio."}
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-[24px] ui-panel p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] flex items-center gap-1.5">
          <BarChart3 className="w-3.5 h-3.5 text-[#3B82F6]" />
          Meta Ads — últimos {windowDays} días
        </h2>
        <div className="inline-flex rounded-xl border border-[#E6E2D8] bg-[#FAF8F3] p-0.5 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setWindowDays(7)}
            className={`px-3 py-1 rounded-lg cursor-pointer ${windowDays === 7 ? "bg-white shadow-sm text-[#141413]" : "text-[#5C5A55]"}`}
          >
            7d
          </button>
          <button
            type="button"
            onClick={() => setWindowDays(30)}
            className={`px-3 py-1 rounded-lg cursor-pointer ${windowDays === 30 ? "bg-white shadow-sm text-[#141413]" : "text-[#5C5A55]"}`}
          >
            30d
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {[
          { label: "Gasto", value: formatMoney(totals.spend, totals.currency) },
          { label: "Impresiones", value: formatNum(totals.impressions) },
          { label: "Alcance", value: formatNum(totals.reach) },
          { label: "Clics", value: formatNum(totals.clicks) },
          { label: "CTR", value: `${avgCtr.toFixed(2)}%` },
          { label: "CPC", value: formatMoney(avgCpc, totals.currency) },
          { label: "Resultados", value: formatNum(totals.results) },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] p-2.5 col-span-1"
          >
            <p className="text-[10px] font-bold uppercase text-[#5C5A55]">{kpi.label}</p>
            <p className="text-sm font-extrabold text-[#141413] mt-0.5 tabular-nums truncate">
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-[#9A968E] text-center py-4">
          Sin filas de métricas en este período. Un admin puede ejecutar un backfill desde el panel
          de vínculos.
        </p>
      ) : (
        <div className="space-y-2">
          <p className="text-[10px] font-bold uppercase text-[#5C5A55]">Tendencia diaria (gasto)</p>
          <div className="flex items-end gap-1 h-28 sm:h-32 overflow-x-auto pb-1">
            {rows.map((r) => (
              <div
                key={r.metric_date}
                className="flex flex-col items-center gap-1 min-w-[28px] flex-1 max-w-[48px]"
                title={`${r.metric_date}: ${formatMoney(r.spend, r.currency)}`}
              >
                <div
                  className="w-full rounded-t-md bg-[#3B82F6]/85 min-h-[4px] transition-all"
                  style={{ height: `${Math.max(4, (r.spend / maxSpend) * 100)}%` }}
                />
                <span className="text-[8px] font-mono text-[#9A968E] rotate-0 sm:-rotate-45 origin-top">
                  {r.metric_date.slice(5)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}