"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { BarChart3, Loader2, Megaphone } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { META_SYNCED_EVENT, readMetaCache, writeMetaCache } from "@/lib/meta/metaCache";
import { trackButtonEdge } from "@/lib/trackButtonEdge";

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
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
          <BarChart3 className="w-3.5 h-3.5 text-[#3B82F6]" />
          Meta Ads — últimos {windowDays} días
        </h2>
        <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-0.5 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setWindowDays(7)}
            className={`px-3 py-1 rounded-lg cursor-pointer transition-colors ${windowDays === 7 ? "bg-[var(--bg-surface)] shadow-sm text-[var(--text-primary)]" : "text-[var(--text-secondary)]"}`}
          >
            7d
          </button>
          <button
            type="button"
            onClick={() => setWindowDays(30)}
            className={`px-3 py-1 rounded-lg cursor-pointer transition-colors ${windowDays === 30 ? "bg-[var(--bg-surface)] shadow-sm text-[var(--text-primary)]" : "text-[var(--text-secondary)]"}`}
          >
            30d
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        {[
          { label: "Gasto", value: formatMoney(totals.spend, totals.currency), dot: "#3B82F6" },
          { label: "Impresiones", value: formatNum(totals.impressions) },
          { label: "Alcance", value: formatNum(totals.reach) },
          { label: "Clics", value: formatNum(totals.clicks) },
          { label: "CTR", value: `${avgCtr.toFixed(2)}%` },
          { label: "CPC", value: formatMoney(avgCpc, totals.currency) },
          { label: "Resultados", value: formatNum(totals.results), dot: "#22C55E" },
        ].map((kpi, idx) => (
          <motion.div
            key={kpi.label}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, delay: idx * 0.02, ease: [0.22, 1, 0.36, 1] }}
            onPointerMove={trackButtonEdge}
            className="ui-edge-light ui-selectable-surface group relative overflow-hidden rounded-2xl bg-[var(--bg-canvas-alt)]/55 border border-[var(--border-subtle)] px-3.5 py-3 flex flex-col justify-between motion-safe:transition-transform duration-200 ease-out motion-safe:hover:-translate-y-0.5"
          >
            <div className="flex items-center justify-between gap-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                {kpi.label}
              </p>
              {kpi.dot && (
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: kpi.dot,
                    boxShadow: `0 0 8px ${kpi.dot}`,
                  }}
                />
              )}
            </div>
            <p className="text-base font-extrabold text-[var(--text-primary)] mt-1.5 tabular-nums truncate">
              {kpi.value}
            </p>
          </motion.div>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)] text-center py-4">
          Sin filas de métricas en este período. Un admin puede ejecutar un backfill desde el panel
          de vínculos.
        </p>
      ) : (
        <div className="space-y-2 pt-1">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            <span>Tendencia diaria (gasto)</span>
            <span className="font-mono">Máx: {formatMoney(maxSpend, totals.currency)}</span>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/35 p-3">
            <div className="flex items-end gap-1.5 h-32 sm:h-36 overflow-x-auto">
              {rows.map((r) => {
                const pct = Math.max(6, Math.round((r.spend / maxSpend) * 100));
                return (
                  <div
                    key={r.metric_date}
                    className="h-full flex flex-col items-center justify-end gap-1 min-w-[30px] flex-1 max-w-[56px] group"
                    title={`${r.metric_date}: ${formatMoney(r.spend, r.currency)} · ${formatNum(r.impressions)} imp · ${formatNum(r.clicks)} clics`}
                  >
                    {windowDays === 7 && (
                      <span className="text-[9px] font-mono font-bold text-[var(--text-secondary)] tabular-nums truncate max-w-full">
                        {formatMoney(r.spend, r.currency)}
                      </span>
                    )}
                    <div className="w-full flex-1 flex items-end">
                      <motion.div
                        initial={{ height: 0 }}
                        animate={{ height: `${pct}%` }}
                        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                        className="w-full rounded-t-lg bg-[#3B82F6]/80 group-hover:bg-[#3B82F6] transition-colors"
                      />
                    </div>
                    <span className="text-[9px] font-mono text-[var(--text-muted)] shrink-0">
                      {r.metric_date.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}