"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  Coins,
  Eye,
  Loader2,
  Megaphone,
  MousePointerClick,
  Percent,
  Target,
  Users,
  Wallet,
} from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { META_SYNCED_EVENT, readMetaCache, writeMetaCache } from "@/lib/meta/metaCache";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import { SlidingGroup } from "@/components/ui/SlidingGroup";
import { SpendAreaLineChart } from "@/components/ui/SpendAreaLineChart";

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
  const [chartMode, setChartMode] = useState<"area" | "line">("area");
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

  const kpis = [
    { label: "Gasto", value: formatMoney(totals.spend, totals.currency), accent: "#3B82F6", Icon: Wallet },
    { label: "Impresiones", value: formatNum(totals.impressions), accent: "#6366F1", Icon: Eye },
    { label: "Alcance", value: formatNum(totals.reach), accent: "#8B5CF6", Icon: Users },
    { label: "Clics", value: formatNum(totals.clicks), accent: "#0EA5E9", Icon: MousePointerClick },
    { label: "CTR", value: `${avgCtr.toFixed(2)}%`, accent: "#F59E0B", Icon: Percent },
    { label: "CPC", value: formatMoney(avgCpc, totals.currency), accent: "#EC4899", Icon: Coins },
    { label: "Resultados", value: formatNum(totals.results), accent: "#22C55E", Icon: Target },
  ];

  return (
    <div className="rounded-[24px] ui-panel p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5 text-[#3B82F6]" />
            Meta Ads — últimos {windowDays} días
          </h2>
          <p className="text-[11px] text-[var(--text-muted)]">
            Resumen consolidado de inversión y rendimiento diario
          </p>
        </div>
        <SlidingGroup
          role="group"
          aria-label="Rango de días"
          className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-1 text-[11px] font-bold"
        >
          {([7, 30] as const).map((days) => (
            <button
              key={days}
              type="button"
              aria-pressed={windowDays === days}
              onClick={() => setWindowDays(days)}
              className="ui-option rounded-lg px-3 py-1 cursor-pointer"
            >
              {days}d
            </button>
          ))}
        </SlidingGroup>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`kpis-${clientId}-${windowDays}`}
          initial="hidden"
          animate="visible"
          exit="exit"
          variants={{
            hidden: { opacity: 0, y: 8, scale: 0.99 },
            visible: {
              opacity: 1,
              y: 0,
              scale: 1,
              transition: { duration: 0.16, ease: [0.22, 1, 0.36, 1], staggerChildren: 0.025 },
            },
            exit: {
              opacity: 0,
              y: -5,
              scale: 0.99,
              transition: { duration: 0.18, ease: "easeOut" },
            },
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-2.5">
            {kpis.map(({ label, value, accent, Icon }) => (
              <motion.div
                key={label}
                variants={{
                  hidden: { opacity: 0, y: 6, scale: 0.97 },
                  visible: {
                    opacity: 1,
                    y: 0,
                    scale: 1,
                    transition: { duration: 0.2, ease: [0.22, 1, 0.36, 1] },
                  },
                }}
                {...edgeLightProps()}
                className="ui-edge-light ui-selectable-surface group relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur-md px-3.5 py-3 flex flex-col justify-between shadow-xs motion-safe:transition-transform duration-200 ease-out motion-safe:hover:-translate-y-0.5"
              >
                <span
                  aria-hidden
                  className="pointer-events-none absolute -right-5 -top-5 size-16 rounded-full opacity-20 blur-xl transition-opacity duration-300 group-hover:opacity-40"
                  style={{ backgroundColor: accent }}
                />
                <div className="relative z-10 flex items-center justify-between gap-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    {label}
                  </p>
                  <span
                    className="grid size-6 shrink-0 place-items-center rounded-lg transition-transform duration-300 ease-out group-hover:scale-110 group-hover:-rotate-6"
                    style={{ backgroundColor: `${accent}1F`, color: accent }}
                  >
                    <Icon className="size-3.5" />
                  </span>
                </div>
                <p className="relative z-10 text-base font-extrabold text-[var(--text-primary)] mt-2 tabular-nums truncate tracking-tight">
                  {value}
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
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <span>Tendencia diaria (gasto)</span>
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                    Máx {formatMoney(maxSpend, totals.currency)}
                  </span>
                  <SlidingGroup
                    role="group"
                    aria-label="Tipo de gráfico"
                    className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-0.5 text-[10px] font-bold normal-case"
                  >
                    <button
                      type="button"
                      aria-pressed={chartMode === "area"}
                      onClick={() => setChartMode("area")}
                      className="ui-option rounded-md px-2 py-0.5 cursor-pointer"
                    >
                      Área
                    </button>
                    <button
                      type="button"
                      aria-pressed={chartMode === "line"}
                      onClick={() => setChartMode("line")}
                      className="ui-option rounded-md px-2 py-0.5 cursor-pointer"
                    >
                      Línea
                    </button>
                  </SlidingGroup>
                </div>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 backdrop-blur-md p-4">
                <SpendAreaLineChart
                  mode={chartMode}
                  accent="#3B82F6"
                  formatValue={(n) => formatMoney(n, totals.currency)}
                  points={rows.map((r) => ({
                    date: r.metric_date,
                    value: r.spend,
                    subtitle: `${formatNum(r.impressions)} imp · ${formatNum(r.clicks)} clics`,
                  }))}
                />
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}