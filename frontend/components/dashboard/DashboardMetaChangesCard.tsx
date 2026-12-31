"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { MOTION_EASING, MOTION_SPRINGS, useSurfaceMotion } from "@/lib/motion/presets";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Info,
  Loader2,
  Minus,
  User,
} from "lucide-react";
import { MASS_DEACTIVATION_THRESHOLD } from "@/lib/meta/healthAlerts";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { CLIENT_PALETTES, type Client } from "@/lib/types";
import {
  CHANGE_KIND_META,
  ENTITY_LEVEL_LABEL,
  formatArtTime,
  formatChangeDetails,
  getArtDateString,
  type MetaStructureChangeRow,
} from "@/lib/meta/changeFormat";
import { META_SYNCED_EVENT, readMetaCache, writeMetaCache } from "@/lib/meta/metaCache";
import {
  buildDailyKpiDeltas,
  diffsOnDate,
  fetchClientDailyKpiDiffs,
  fetchMetaDailyRibbonSeries,
  newestKpiDate,
  sumDailyKpiValues,
  type ClientDailyKpiDiff,
  type DailyKpiDelta,
  type DailyKpiKey,
  type KpiComparePeriod,
  type MetaDailyRibbonPoint,
} from "@/lib/meta/dailyKpiDiff";
import { ShareMetaToChatButton } from "@/components/clients/ShareMetaToChatButton";
import { ClientAvatar } from "@/components/clients/ClientAvatar";
import { getMetaChangeEventIso, groupMetaChangesByClientSorted } from "@/lib/meta/structureChangeSort";
import { fetchMetaStructureChangesForToday } from "@/lib/meta/metaStructureChangesQuery";
import { MetaChangeAdsManagerButton } from "@/components/meta/MetaChangeAdsContext";
import { CollapsibleChevron } from "@/components/ui/Collapsible";
import { CollapsibleGrid } from "@/components/ui/CollapsibleGrid";
import { ActivityRibbon } from "@/components/ui/ActivityRibbon";
import { edgeLightProps } from "@/components/ui/EdgeLight";

const MAX_ITEMS_PER_CLIENT = 5;
const DEFAULT_VISIBLE_CLIENTS = 5;

const PERIOD_OPTIONS: { id: KpiComparePeriod; label: string }[] = [
  { id: "day", label: "Día" },
  { id: "week", label: "Semana" },
  { id: "month", label: "Mes" },
];

const PERIOD_TITLE: Record<KpiComparePeriod, string> = {
  day: "día vs anterior",
  week: "semana vs anterior",
  month: "mes vs anterior",
};

const PERIOD_HINT: Record<KpiComparePeriod, string> = {
  day: "Cada número es el total de un solo día del dossier, contra el día anterior (no es acumulado de 7 días). Los dos días suman exactamente los mismos clientes.",
  week: "Cada número suma los últimos 7 días con datos del dossier, contra los 7 días previos, sobre los mismos clientes.",
  month: "Cada número suma el mes de la última actualización del dossier, contra el mes anterior, sobre los mismos clientes.",
};

interface DashboardMetaChangesCardProps {
  clients: Client[];
  clientFilter: string;
  selectedFlavorId: string | null;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const PRIMARY_CARD_METRICS: {
  key: DailyKpiKey;
  label: string;
  cardClass: string;
  chartShellClass: string;
  unit: string;
  accent: string;
}[] = [
  {
    key: "spend",
    label: "Gasto",
    cardClass: "meta-kpi-card--spend",
    chartShellClass: "meta-kpi-chart-shell--spend",
    unit: "",
    accent: "#C49A1A",
  },
  {
    key: "messages",
    label: "Mensajes",
    cardClass: "meta-kpi-card--messages",
    chartShellClass: "meta-kpi-chart-shell--messages",
    unit: "msj.",
    accent: "#C85A82",
  },
  {
    key: "purchases",
    label: "Ventas",
    cardClass: "meta-kpi-card--purchases",
    chartShellClass: "meta-kpi-chart-shell--purchases",
    unit: "ventas",
    accent: "#3E8E41",
  },
  {
    key: "clicks",
    label: "Tráfico",
    cardClass: "meta-kpi-card--clicks",
    chartShellClass: "meta-kpi-chart-shell--clicks",
    unit: "clics",
    accent: "#2B6CB0",
  },
];

function MetricMotifShape({ metric }: { metric: DailyKpiKey }) {
  switch (metric) {
    case "spend":
      // Moneda con signo $ recortado
      return (
        <svg width="102" height="102" viewBox="0 0 100 100" fill="none" aria-hidden="true">
          <circle cx="50" cy="50" r="40" fill="currentColor" />
          <path
            d="M50 26v48M61 36c0-5-5-8-11-8s-11 3-11 8 5 7.5 11 9 11 4 11 9-5 8-11 8-11-3-11-8"
            stroke="var(--meta-card-bg)"
            strokeWidth="7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "messages":
      // Burbuja de chat redondeada
      return (
        <svg width="102" height="102" viewBox="0 0 100 100" fill="none" aria-hidden="true">
          <path
            d="M16 48c0-18.8 15.2-32 34-32s34 13.2 34 32-15.2 32-34 32c-5.5 0-10.8-1.1-15.5-3.2L18 84l4.4-14.3C18.3 63.8 16 56.2 16 48Z"
            fill="currentColor"
          />
          <circle cx="38" cy="48" r="5" fill="var(--meta-card-bg)" />
          <circle cx="50" cy="48" r="5" fill="var(--meta-card-bg)" />
          <circle cx="62" cy="48" r="5" fill="var(--meta-card-bg)" />
        </svg>
      );
    case "purchases":
      // Bolsa de compras
      return (
        <svg width="100" height="100" viewBox="0 0 100 100" fill="none" aria-hidden="true">
          <path
            d="M35 34v-6a15 15 0 0 1 30 0v6"
            stroke="currentColor"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <path
            d="M22 36a6 6 0 0 1 6-6h44a6 6 0 0 1 6 6l4 44a10 10 0 0 1-10 11H28a10 10 0 0 1-10-11l4-44Z"
            fill="currentColor"
          />
          <circle cx="38" cy="48" r="4.5" fill="var(--meta-card-bg)" />
          <circle cx="62" cy="48" r="4.5" fill="var(--meta-card-bg)" />
        </svg>
      );
    case "clicks":
      // Cursor de clic con ondas
      return (
        <svg width="100" height="100" viewBox="0 0 100 100" fill="none" aria-hidden="true">
          <path
            d="M36 22a4 4 0 0 1 6.5-3.1l40 31.8a4 4 0 0 1-2.1 7.1l-18.3 2.1 9.5 18.2a4 4 0 0 1-1.7 5.4l-6.3 3.2a4 4 0 0 1-5.4-1.7l-9.3-18.1-13.3 12.1A4 4 0 0 1 29 76.1l7-54.1Z"
            fill="currentColor"
          />
          <path
            d="M22 18l-4 8M14 34l8-1"
            stroke="currentColor"
            strokeWidth="6"
            strokeLinecap="round"
          />
        </svg>
      );
    default:
      return null;
  }
}

const SECONDARY_CHART_METRICS: {
  key: DailyKpiKey;
  label: string;
  short: string;
  unit: string;
  accent: string;
}[] = [
  { key: "impressions", label: "Impresiones", short: "Impresiones", unit: "imp.", accent: "#6366F1" },
  { key: "reach", label: "Alcance", short: "Alcance", unit: "personas", accent: "#0EA5E9" },
];

function getMetricMeta(key: DailyKpiKey) {
  const primary = PRIMARY_CARD_METRICS.find((m) => m.key === key);
  if (primary) {
    return {
      label: primary.key === "spend" ? "Gasto Meta" : primary.label,
      unit: primary.unit,
      accent: primary.accent,
    };
  }
  const secondary = SECONDARY_CHART_METRICS.find((m) => m.key === key);
  return {
    label: secondary?.label ?? "Gasto Meta",
    unit: secondary?.unit ?? "",
    accent: secondary?.accent ?? "#3B82F6",
  };
}

/**
 * Rojo solo para alertas (baja en ventas, mensajes o tráfico).
 * La variación del gasto siempre se muestra en gris neutro.
 */
function getDeltaTone(
  key: DailyKpiKey,
  delta: number,
  variant: "card" | "table",
): string {
  if (key === "spend" || delta === 0) {
    return variant === "card" ? "meta-kpi-delta--neutral" : "text-[var(--text-muted)]";
  }
  if (delta > 0) {
    return variant === "card" ? "meta-kpi-delta--good" : "dashboard-kpi-delta--up";
  }
  return variant === "card" ? "meta-kpi-delta--alert" : "dashboard-kpi-delta--down";
}

function DeltaArrow({ delta }: { delta: number }) {
  if (delta > 0) return <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />;
  if (delta < 0) return <ArrowDownRight className="w-3 h-3 shrink-0" aria-hidden="true" />;
  return <Minus className="w-3 h-3 shrink-0" aria-hidden="true" />;
}

export function DashboardMetaChangesCard({
  clients,
  clientFilter,
  selectedFlavorId,
  open: openProp,
  onOpenChange,
}: DashboardMetaChangesCardProps) {
  const surfaceMotion = useSurfaceMotion();
  const [rows, setRows] = useState<MetaStructureChangeRow[]>([]);
  const [kpiDiffs, setKpiDiffs] = useState<ClientDailyKpiDiff[]>([]);
  const [ribbonSeries, setRibbonSeries] = useState<MetaDailyRibbonPoint[]>([]);
  const [ribbonMetric, setRibbonMetric] = useState<DailyKpiKey>("spend");
  const [loading, setLoading] = useState(true);
  const [internalOpen, setInternalOpen] = useState(true);
  const open = openProp ?? internalOpen;
  const toggleOpen = () => {
    const next = !open;
    if (openProp === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };
  const [changesOpen, setChangesOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [period, setPeriod] = useState<KpiComparePeriod>("day");
  const infoRef = useRef<HTMLDivElement>(null);

  const selectRibbonMetric = useCallback((next: DailyKpiKey) => {
    setRibbonMetric(next);
  }, []);

  useEffect(() => {
    if (!infoOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (infoRef.current?.contains(e.target as Node)) return;
      setInfoOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setInfoOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [infoOpen]);

  const load = useCallback(
    async (forceRefresh = false) => {
      const todayStr = getArtDateString(0);
      const cacheKey = `dashboard-changes:${selectedFlavorId ?? "default"}:${clientFilter}:${todayStr}:${period}`;
      if (!forceRefresh) {
        const cached = readMetaCache<MetaStructureChangeRow[]>(cacheKey);
        if (cached) {
          setRows(cached);
          const [diffs, series] = await Promise.all([
            fetchClientDailyKpiDiffs({
              clientFilter,
              flavorId: selectedFlavorId,
              period,
            }),
            fetchMetaDailyRibbonSeries({
              clientFilter,
              flavorId: selectedFlavorId,
              period,
            }),
          ]);
          setKpiDiffs(diffs);
          setRibbonSeries(series);
          setLoading(false);
          return;
        }
      }
      if (!isSupabaseConfigured()) {
        setRows([]);
        setRibbonSeries([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const [nextRows, nextDiffs, nextSeries] = await Promise.all([
          fetchMetaStructureChangesForToday({
            clientFilter,
            limit: 200,
          }),
          fetchClientDailyKpiDiffs({ clientFilter, flavorId: selectedFlavorId, period }),
          fetchMetaDailyRibbonSeries({ clientFilter, flavorId: selectedFlavorId, period }),
        ]);
        setRows(nextRows);
        setKpiDiffs(nextDiffs);
        setRibbonSeries(nextSeries);
        writeMetaCache(cacheKey, nextRows);
      } finally {
        setLoading(false);
      }
    },
    [clientFilter, period, selectedFlavorId],
  );

  useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
    const onSynced = () => {
      void load(true);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void load(true);
    };
    window.addEventListener(META_SYNCED_EVENT, onSynced);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener(META_SYNCED_EVENT, onSynced);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  const clientMap = useMemo(
    () => new Map(clients.map((c) => [c.id, c])),
    [clients],
  );

  const summary = useMemo(() => {
    let added = 0;
    let changed = 0;
    let deactivated = 0;
    for (const r of rows) {
      if (r.change_kind === "added") added++;
      else if (r.change_kind === "changed") changed++;
      else if (r.change_kind === "deactivated") deactivated++;
    }
    return { added, changed, deactivated };
  }, [rows]);

  const groupedByClient = useMemo(() => groupMetaChangesByClientSorted(rows), [rows]);

  const massDeactivationAnomalies = useMemo(() => {
    const out: { clientId: string; clientName: string; count: number }[] = [];
    for (const [cid, list] of groupedByClient) {
      const deactivatedCount = list.filter((r) => r.change_kind === "deactivated").length;
      if (deactivatedCount >= MASS_DEACTIVATION_THRESHOLD) {
        out.push({
          clientId: cid,
          clientName: clientMap.get(cid)?.name ?? "Cliente",
          count: deactivatedCount,
        });
      }
    }
    return out.sort((a, b) => b.count - a.count);
  }, [clientMap, groupedByClient]);

  const hasSummary = rows.length > 0;

  // Comparación estricta: ambos días suman exactamente los mismos clientes.
  // Si faltan clientes actualizados en el día más nuevo o falta período anterior,
  // mostramos "X de Y clientes actualizados" y ocultamos la variación hasta que sea comparable.
  const kpiSummary = useMemo(() => {
    if (kpiDiffs.length === 0) return null;
    const currentDate = newestKpiDate(kpiDiffs);
    if (!currentDate) return null;

    const onCurrentDate = diffsOnDate(kpiDiffs, currentDate);
    const aligned = onCurrentDate.filter((item) => !item.previousMissing);
    const totalClients = kpiDiffs.length;
    const updatedCount = onCurrentDate.length;
    const isMultiClient = clientFilter === "all" && totalClients > 1;
    const isPartial = isMultiClient && updatedCount < totalClients;
    const hasPrevious = aligned.length > 0;
    const isComparable = hasPrevious && !isPartial;

    const source = hasPrevious ? aligned : onCurrentDate;
    const current = sumDailyKpiValues(source.map((item) => item.current));
    const previous = sumDailyKpiValues(source.map((item) => item.previous));

    return {
      currentDate,
      previousDate: source[0]?.previousDate ?? kpiDiffs[0].previousDate,
      currentLabel: source[0]?.currentLabel,
      previousLabel: source[0]?.previousLabel,
      currency: source[0]?.currency ?? kpiDiffs[0].currency,
      deltas: buildDailyKpiDeltas(current, previous),
      updatedCount,
      totalClients,
      isPartial,
      isComparable,
      previousMissing: !hasPrevious,
    };
  }, [kpiDiffs, clientFilter]);

  const activeMetricMeta = getMetricMeta(ribbonMetric);
  const ribbonCurrency =
    ribbonSeries[ribbonSeries.length - 1]?.currency ?? kpiSummary?.currency ?? "ARS";
  const ribbonData = useMemo(
    () =>
      ribbonSeries.map((pt) => ({
        label: pt.label,
        value: pt.values[ribbonMetric],
        subtitle:
          ribbonMetric === "spend"
            ? `${pt.values.clicks.toLocaleString("es-AR")} clics · ${pt.values.purchases.toLocaleString("es-AR")} ventas`
            : `${formatKpiValue("spend", pt.values.spend, pt.currency)} invertidos`,
        changeCount: pt.changeCount,
      })),
    [ribbonSeries, ribbonMetric],
  );

  const rangeLine = kpiSummary
    ? `${kpiSummary.currentLabel ?? formatDayLabel(kpiSummary.currentDate)} vs ${kpiSummary.previousLabel ?? formatDayLabel(kpiSummary.previousDate)}`
    : null;

  return (
    <section className="min-w-0 max-w-full rounded-[22px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
      {massDeactivationAnomalies.length > 0 && (
        <div
          role="alert"
          className="keep-light mb-3 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 space-y-2"
        >
          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#991B1B] inline-flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626]" />
            Anomalía de Meta Ads detectada hoy
          </p>
          <div className="flex flex-wrap gap-2">
            {massDeactivationAnomalies.map((item) => (
              <Link
                key={item.clientId}
                href={`/clients/${item.clientId}`}
                className="inline-flex items-center gap-1 rounded-lg border border-[#F87171] bg-white px-2.5 py-1 text-[11px] font-bold text-[#7F1D1D] hover:bg-[#FEE2E2] transition-colors"
              >
                {item.clientName}: {item.count} desactivados
                <ArrowUpRight className="w-3 h-3 text-[#DC2626]" />
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Encabezado simplificado: título + info + una línea de fechas | Día/Semana/Mes */}
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-expanded={open}
              onClick={toggleOpen}
              className="inline-flex items-center gap-2 min-w-0 text-left text-sm font-bold text-[var(--text-primary)] cursor-pointer hover:opacity-80"
            >
              <CollapsibleChevron open={open} className="w-4 h-4 text-[var(--text-muted)]" />
              <span className="truncate">Meta: {PERIOD_TITLE[period]}</span>
            </button>

            <div ref={infoRef} className="relative inline-flex items-center">
              <button
                type="button"
                aria-label="Cómo se calcula la comparación"
                aria-expanded={infoOpen}
                onClick={() => setInfoOpen((prev) => !prev)}
                className="inline-flex size-5 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              >
                <Info className="size-3.5" />
              </button>
              {infoOpen && (
                <div
                  role="tooltip"
                  className="absolute left-0 top-6 z-30 w-72 max-w-[calc(100vw-3rem)] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-[11px] leading-relaxed text-[var(--text-secondary)] shadow-[var(--shadow-float)] space-y-1.5"
                >
                  <p>{PERIOD_HINT[period]}</p>
                  <p className="text-[var(--text-muted)]">
                    La variación del gasto se muestra en gris neutro. El rojo se reserva para alertas de baja en ventas, mensajes o tráfico.
                  </p>
                  <p className="text-[var(--text-muted)]">
                    Seguidores se suman cuando exista un historial diario de Instagram.
                  </p>
                </div>
              )}
            </div>

            {hasSummary && (
              <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold">
                {summary.added > 0 && (
                  <span className="keep-light rounded-full border border-[#BBF7D0] bg-[#DCFCE7] text-[#15803D] px-2 py-0.5">
                    +{summary.added} {summary.added === 1 ? "nuevo" : "nuevos"}
                  </span>
                )}
                {summary.changed > 0 && (
                  <span className="keep-light rounded-full border border-[#BFDBFE] bg-[#DBEAFE] text-[#1D4ED8] px-2 py-0.5">
                    {summary.changed} {summary.changed === 1 ? "modificado" : "modificados"}
                  </span>
                )}
                {summary.deactivated > 0 && (
                  <span className="keep-light rounded-full border border-[#FECACA] bg-[#FEE2E2] text-[#B91C1C] px-2 py-0.5">
                    {summary.deactivated} {summary.deactivated === 1 ? "desactivado" : "desactivados"}
                  </span>
                )}
              </div>
            )}
          </div>

          {rangeLine && (
            <div className="flex flex-wrap items-center gap-2.5 pl-6 text-[11px]">
              <span className="font-semibold text-[var(--text-muted)]">{rangeLine}</span>
              {kpiSummary?.isPartial && (
                <div className="inline-flex items-center gap-2 rounded-full bg-[var(--bg-muted)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                  <span>
                    {kpiSummary.updatedCount} de {kpiSummary.totalClients} clientes actualizados
                  </span>
                  <span
                    className="h-1.5 w-16 rounded-full bg-[var(--border-subtle)] overflow-hidden shrink-0"
                    aria-hidden="true"
                  >
                    <span
                      className="block h-full rounded-full bg-[var(--text-primary)]/70 transition-[width] duration-300"
                      style={{
                        width: `${Math.max(4, Math.min(100, (kpiSummary.updatedCount / Math.max(1, kpiSummary.totalClients)) * 100))}%`,
                      }}
                    />
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="relative inline-flex max-w-full overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-0.5 [-webkit-overflow-scrolling:touch] shrink-0">
          {PERIOD_OPTIONS.map((option) => {
            const active = period === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={active}
                onClick={() => setPeriod(option.id)}
                className={`relative shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                  active
                    ? "text-[var(--bg-surface)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="meta-period-pill"
                    transition={surfaceMotion.layout}
                    className="pointer-events-none absolute inset-0 rounded-lg bg-[var(--text-primary)]"
                    aria-hidden
                  />
                )}
                <span className="relative z-10">{option.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <CollapsibleGrid open={open}>
        <div className="space-y-3 pt-3">
          {loading ? (
            <div className="flex items-center gap-2 py-2 text-xs text-[var(--text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              Consultando KPIs diarios de Meta...
            </div>
          ) : (
            <>
              {kpiSummary ? (
                <div className="space-y-3">
                  {/* Bloque conectado: 4 tarjetas pastel + solapa líquida + gráfico */}
                  <div className="relative">
                    <PrimaryKpiCards
                      deltas={kpiSummary.deltas}
                      currency={kpiSummary.currency}
                      activeKey={ribbonMetric}
                      onSelect={selectRibbonMetric}
                      showDelta={kpiSummary.isComparable}
                      hasChartBelow={ribbonData.length > 0}
                    />

                    {/* Gráfico diario conectado a la tarjeta activa */}
                    {ribbonData.length > 0 && (
                      <div
                        className={`meta-kpi-chart-shell relative z-10 mt-2.5 rounded-2xl p-3.5 ${
                          ribbonMetric === "spend"
                            ? "lg:rounded-tl-none"
                            : ribbonMetric === "clicks"
                              ? "lg:rounded-tr-none"
                              : ""
                        } ${
                          PRIMARY_CARD_METRICS.find((m) => m.key === ribbonMetric)
                            ?.chartShellClass ?? "bg-[var(--bg-canvas)]/60 border border-[var(--border-subtle)]"
                        }`}
                      >
                        <ActivityRibbon
                          embedded
                          data={ribbonData}
                          label={activeMetricMeta.label}
                          unit={ribbonMetric === "spend" ? ribbonCurrency : activeMetricMeta.unit}
                          color={activeMetricMeta.accent}
                          height={118}
                          showDelta={kpiSummary.isComparable && ribbonMetric !== "spend"}
                          formatValue={(n) => formatKpiValue(ribbonMetric, n, ribbonCurrency)}
                          headerRight={
                            <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[var(--bg-surface)]/75 p-0.5 text-[10px] font-bold">
                              {SECONDARY_CHART_METRICS.map((m) => (
                                <button
                                  key={m.key}
                                  type="button"
                                  aria-pressed={ribbonMetric === m.key}
                                  onClick={() => selectRibbonMetric(m.key)}
                                  className={`rounded-md px-2 py-0.5 cursor-pointer transition-colors ${
                                    ribbonMetric === m.key
                                      ? "bg-[var(--text-primary)] text-[var(--bg-surface)]"
                                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                                  }`}
                                >
                                  {m.short}
                                </button>
                              ))}
                            </div>
                          }
                        />
                      </div>
                    )}
                  </div>

                  {clientFilter === "all" && kpiDiffs.length > 1 ? (
                    <ClientKpiTable diffs={kpiDiffs} clientMap={clientMap} />
                  ) : null}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-muted)]/30 px-3 py-3 text-xs text-[var(--text-muted)]">
                  Todavía no hay métricas diarias de Meta para comparar.
                </div>
              )}

              <button
                type="button"
                aria-expanded={changesOpen}
                onClick={() => setChangesOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--text-secondary)] cursor-pointer hover:text-[var(--text-primary)]"
              >
                <CollapsibleChevron open={changesOpen} className="w-3.5 h-3.5" />
                Cambios de estructura hoy ({rows.length})
              </button>

              {changesOpen ? (
                groupedByClient.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-muted)]/30 px-3 py-3 text-xs text-[var(--text-muted)]">
                    Sin cambios registrados hoy en Meta Ads.
                  </div>
                ) : (
                  <motion.div layout className="space-y-2.5">
                    {groupedByClient.map(([cId, items]) => {
                      const client = clientMap.get(cId);
                      const palette = client
                        ? CLIENT_PALETTES[client.palette] ?? CLIENT_PALETTES.amber
                        : CLIENT_PALETTES.amber;
                      const visibleItems = items.slice(0, MAX_ITEMS_PER_CLIENT);
                      const hiddenCount = items.length - visibleItems.length;

                      return (
                        <div key={cId} className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: palette.accent }}
                              />
                              <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                                {client?.name ?? "Cliente"}
                              </span>
                              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-1.5 py-px text-[9px] font-bold text-[var(--text-secondary)] shrink-0">
                                {items.length} {items.length === 1 ? "cambio" : "cambios"}
                              </span>
                            </div>

                            {client && (
                              <Link
                                href={`/clients/${client.id}?tab=marketing`}
                                className="link-accent-alt inline-flex items-center gap-0.5 text-[10px] font-bold shrink-0"
                              >
                                Ver dossier <ArrowUpRight className="w-3 h-3" />
                              </Link>
                            )}
                          </div>

                          <ul className="space-y-1.5">
                            {visibleItems.map((item) => {
                              const kindMeta = CHANGE_KIND_META[item.change_kind];
                              const details = formatChangeDetails(item);
                              const timeStr = formatArtTime(getMetaChangeEventIso(item));
                              return (
                                <li key={item.id}>
                                  <div
                                    {...edgeLightProps()}
                                    className="ui-edge-light ui-row-control ui-selectable-surface group relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 transition-colors hover:border-[var(--border-strong)]"
                                  >
                                    <div className="relative z-10 flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                                      <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-1 min-w-0">
                                          <span
                                            className={`keep-light inline-flex items-center rounded-full border px-1.5 py-px text-[9px] font-bold shrink-0 ${kindMeta.badgeClass}`}
                                          >
                                            {kindMeta.label}
                                          </span>
                                          <span className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-1.5 py-px text-[9px] font-bold text-[var(--text-secondary)] shrink-0">
                                            {ENTITY_LEVEL_LABEL[item.entity_level]}
                                          </span>
                                          {timeStr && (
                                            <span className="font-mono text-[10px] tabular-nums text-[var(--text-muted)] shrink-0">
                                              {timeStr}
                                            </span>
                                          )}
                                        </div>
                                        <p className="text-[13px] font-bold text-[var(--text-primary)] truncate leading-tight mt-0.5">
                                          {item.entity_name}
                                        </p>
                                        {details.length > 0 && (
                                          <p className="text-[10px] text-[var(--text-secondary)] truncate leading-tight">
                                            {details.join(" · ")}
                                          </p>
                                        )}
                                      </div>

                                      <div className="flex items-center gap-1.5 shrink-0 text-[10px] text-[var(--text-muted)]">
                                        {item.actor_name && (
                                          <span className="inline-flex items-center gap-0.5 font-semibold max-w-[8rem] truncate">
                                            <User className="w-3 h-3 shrink-0" />
                                            {item.actor_name}
                                          </span>
                                        )}
                                        <MetaChangeAdsManagerButton
                                          clients={clients}
                                          clientId={cId}
                                          row={item}
                                        />
                                        <ShareMetaToChatButton
                                          compact
                                          clientId={cId}
                                          clientName={client?.name}
                                          title={`${kindMeta.label} · ${ENTITY_LEVEL_LABEL[item.entity_level]}: ${item.entity_name}`}
                                          summary={[
                                            "Hoy",
                                            timeStr ? `${timeStr} hs` : "",
                                            item.actor_name ? `por ${item.actor_name}` : "",
                                            details.length > 0 ? details.join(" · ") : "",
                                          ]
                                            .filter(Boolean)
                                            .join(" · ")}
                                        />
                                      </div>
                                    </div>
                                  </div>
                                </li>
                              );
                            })}
                          </ul>

                          {hiddenCount > 0 && client && (
                            <Link
                              href={`/clients/${client.id}?tab=marketing`}
                              className="inline-block pl-0.5 text-[10px] font-bold text-[var(--accent-primary)] hover:underline"
                            >
                              + {hiddenCount} {hiddenCount === 1 ? "cambio más" : "cambios más"} en el dossier →
                            </Link>
                          )}
                        </div>
                      );
                    })}
                  </motion.div>
                )
              ) : null}
            </>
          )}
        </div>
      </CollapsibleGrid>
    </section>
  );
}

function formatSigned(key: DailyKpiDelta["key"], delta: number, currency: string): string {
  const sign = delta > 0 ? "+" : "";
  return `${sign}${formatKpiValue(key, delta, currency)}`;
}

type SortColumn = "client" | "date" | "purchases" | "messages" | "clicks" | "spend";

function ClientKpiTable({
  diffs,
  clientMap,
}: {
  diffs: ClientDailyKpiDiff[];
  clientMap: Map<string, Client>;
}) {
  const router = useRouter();
  const [sortCol, setSortCol] = useState<SortColumn>("clicks");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
  const [sortBy, setSortBy] = useState<"delta" | "current">("current");
  const [showAll, setShowAll] = useState(false);

  const toggleSort = (col: SortColumn) => {
    if (sortCol === col) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortCol(col);
      setSortDir(col === "client" ? "asc" : "desc");
    }
  };

  const sortedDiffs = useMemo(() => {
    const arr = [...diffs];
    arr.sort((a, b) => {
      let cmp = 0;
      if (sortCol === "client") {
        const na = clientMap.get(a.clientId)?.name ?? "";
        const nb = clientMap.get(b.clientId)?.name ?? "";
        cmp = na.localeCompare(nb, "es");
      } else if (sortCol === "date") {
        cmp = String(a.currentDate ?? "").localeCompare(String(b.currentDate ?? ""));
      } else {
        if (sortBy === "delta") {
          const aMissing = Boolean(a.previousMissing);
          const bMissing = Boolean(b.previousMissing);
          if (aMissing !== bMissing) return aMissing ? 1 : -1;
        }
        const ia = a.deltas.find((d) => d.key === sortCol);
        const ib = b.deltas.find((d) => d.key === sortCol);
        const va = sortBy === "delta" ? (ia?.delta ?? 0) : (ia?.current ?? 0);
        const vb = sortBy === "delta" ? (ib?.delta ?? 0) : (ib?.current ?? 0);
        cmp = va - vb;
      }
      return sortDir === "desc" ? -cmp : cmp;
    });
    return arr;
  }, [diffs, clientMap, sortCol, sortDir, sortBy]);

  const visibleDiffs = showAll ? sortedDiffs : sortedDiffs.slice(0, DEFAULT_VISIBLE_CLIENTS);
  const hiddenCount = sortedDiffs.length - visibleDiffs.length;

  const indicator = (col: SortColumn) =>
    sortCol === col ? (sortDir === "desc" ? " ▼" : " ▲") : "";

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-[10px]">
        <span className="font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Por cliente ({sortedDiffs.length})
        </span>
        <div className="flex items-center gap-1">
          <span className="font-semibold text-[var(--text-muted)] hidden sm:inline">Ordenar por:</span>
          <button
            type="button"
            onClick={() => setSortBy("current")}
            className={`rounded-full px-2 py-0.5 font-bold cursor-pointer transition-colors ${
              sortBy === "current"
                ? "bg-[var(--text-primary)] text-[var(--bg-surface)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
            }`}
          >
            Valor
          </button>
          <button
            type="button"
            onClick={() => setSortBy("delta")}
            className={`rounded-full px-2 py-0.5 font-bold cursor-pointer transition-colors ${
              sortBy === "delta"
                ? "bg-[var(--text-primary)] text-[var(--bg-surface)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
            }`}
          >
            Variación
          </button>
        </div>
      </div>

      {/* Sin scroll vertical interno: solo horizontal en pantallas angostas */}
      <div className="max-w-full min-w-0 overflow-x-auto rounded-2xl border border-[var(--border-subtle)] [-webkit-overflow-scrolling:touch]">
        <table className="w-full min-w-[600px] border-collapse text-left">
          <thead className="bg-[var(--bg-canvas)]/65 text-[9px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            <tr>
              {(
                [
                  ["client", "Cliente", "px-3"],
                  ["date", "Día", "px-2"],
                  ["purchases", "Ventas", "px-2"],
                  ["messages", "Mensajes", "px-2"],
                  ["clicks", "Tráfico", "px-2"],
                  ["spend", "Gasto", "px-3"],
                ] as const
              ).map(([col, label, pad]) => (
                <th key={col} className={`${pad} py-2 font-bold`}>
                  <button
                    type="button"
                    onClick={() => toggleSort(col)}
                    className={`cursor-pointer uppercase hover:text-[var(--text-primary)] transition-colors whitespace-nowrap ${
                      sortCol === col ? "text-[var(--text-primary)]" : ""
                    }`}
                  >
                    {label}
                    {indicator(col)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleDiffs.map((diff) => {
              const client = clientMap.get(diff.clientId);
              const palette = client
                ? CLIENT_PALETTES[client.palette] ?? CLIENT_PALETTES.rose
                : CLIENT_PALETTES.rose;
              const byKey = Object.fromEntries(diff.deltas.map((item) => [item.key, item]));
              const href = client ? `/clients/${client.id}?tab=marketing` : null;

              const openDossier = () => {
                if (href) router.push(href);
              };

              return (
                <tr
                  key={diff.clientId}
                  {...edgeLightProps()}
                  onClick={openDossier}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openDossier();
                    }
                  }}
                  tabIndex={href ? 0 : undefined}
                  role={href ? "link" : undefined}
                  aria-label={client ? `Abrir dossier de ${client.name}` : undefined}
                  className={`ui-edge-light ui-row-control ui-selectable-surface relative border-t border-[var(--border-subtle)] transition-colors ${
                    href ? "cursor-pointer focus-visible:outline-none focus-visible:bg-[var(--bg-muted)]/70" : ""
                  }`}
                >
                  <td className="px-3 py-2.5 max-w-[14rem]">
                    <div className="flex items-center gap-2 min-w-0">
                      <ClientAvatar
                        name={client?.name ?? "Cliente"}
                        avatarUrl={client?.dossier?.avatarUrl}
                        accent={palette.bg}
                        textColor="#141413"
                        size="sm"
                      />
                      <span
                        className="truncate text-xs font-bold text-[var(--text-primary)]"
                        title={client?.name ?? "Cliente"}
                      >
                        {client?.name ?? "Cliente"}
                      </span>
                    </div>
                  </td>
                  <td className="px-2 py-2.5 text-[10px] font-semibold tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                    {diff.currentLabel ?? formatDayLabel(diff.currentDate)}
                  </td>
                  {(["purchases", "messages", "clicks", "spend"] as const).map((key, colIdx) => {
                    const item = byKey[key];
                    const tone = diff.previousMissing
                      ? "text-[var(--text-muted)]"
                      : getDeltaTone(key, item.delta, "table");
                    return (
                      <td
                        key={key}
                        className={`${colIdx === 3 ? "px-3" : "px-2"} py-2.5 tabular-nums whitespace-nowrap`}
                      >
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-xs font-extrabold text-[var(--text-primary)]">
                            {formatKpiValue(key, item.current, diff.currency)}
                          </span>
                          {diff.previousMissing ? (
                            <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                              sin ant.
                            </span>
                          ) : (
                            <span className={`inline-flex items-center gap-0.5 text-[10px] font-bold ${tone}`}>
                              <DeltaArrow delta={item.delta} />
                              {formatSigned(key, item.delta, diff.currency)}
                            </span>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {sortedDiffs.length > DEFAULT_VISIBLE_CLIENTS && (
        <div className="flex justify-center pt-0.5">
          <button
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-muted)] px-3.5 py-1 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            {showAll ? "Ver menos" : `Ver todos (${hiddenCount} más)`}
          </button>
        </div>
      )}
    </div>
  );
}

function formatDayLabel(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return iso;
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("es-AR", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function formatKpiValue(key: DailyKpiDelta["key"], value: number, currency: string): string {
  if (key === "spend") {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: currency || "ARS",
      maximumFractionDigits: 0,
    }).format(value);
  }
  return new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 }).format(value);
}

function PrimaryKpiCards({
  deltas,
  currency,
  activeKey,
  onSelect,
  showDelta,
  hasChartBelow,
}: {
  deltas: DailyKpiDelta[];
  currency: string;
  activeKey: DailyKpiKey;
  onSelect: (key: DailyKpiKey) => void;
  showDelta: boolean;
  hasChartBelow: boolean;
}) {
  const reducedMotion = useReducedMotion();
  const byKey = new Map(deltas.map((d) => [d.key, d]));

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: reducedMotion ? 0 : 0.04 } },
      }}
      className="relative z-20 grid grid-cols-2 lg:grid-cols-4 gap-2.5"
    >
      {PRIMARY_CARD_METRICS.map((meta, idx, arr) => {
        const item = byKey.get(meta.key);
        if (!item) return null;
        const isFirst = idx === 0;
        const isLast = idx === arr.length - 1;
        const isActive = activeKey === meta.key;
        const tone = getDeltaTone(meta.key, item.delta, "card");
        const formattedValue = formatKpiValue(meta.key, item.current, currency);

        return (
          <motion.button
            key={meta.key}
            type="button"
            aria-pressed={isActive}
            onClick={() => onSelect(meta.key)}
            variants={{
              hidden: reducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 },
              visible: {
                opacity: 1,
                y: 0,
                transition: { duration: 0.24, ease: MOTION_EASING.editorial },
              },
            }}
            className={`meta-kpi-card ${meta.cardClass} ${
              isActive
                ? `meta-kpi-card--active z-20 ${hasChartBelow ? "lg:rounded-b-none" : ""}`
                : "hover:-translate-y-0.5 z-10"
            } group relative rounded-[22px] px-4 py-3.5 min-h-[112px] flex flex-col justify-between text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--text-primary)]`}
          >
            {/* Contenedor que recorta la figura geométrica sin recortar la unión inferior */}
            <div
              className={`pointer-events-none absolute inset-0 overflow-hidden rounded-[22px] ${
                isActive && hasChartBelow ? "lg:rounded-b-none" : ""
              }`}
            >
              <div className="meta-kpi-motif absolute -right-4 -bottom-4" aria-hidden="true">
                <MetricMotifShape metric={meta.key} />
              </div>
            </div>

            {/* Unión orgánica: solo se despliega en la tarjeta destino al llegar (sin barra viajando) */}
            <AnimatePresence>
              {isActive && hasChartBelow && (
                <motion.span
                  key={`connector-${meta.key}`}
                  aria-hidden="true"
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scaleY: 0 }}
                  animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scaleY: 1 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scaleY: 0 }}
                  transition={
                    reducedMotion
                      ? { duration: 0.12 }
                      : { duration: 0.24, ease: MOTION_EASING.editorial }
                  }
                  style={{
                    backgroundColor: "var(--meta-card-bg)",
                    transformOrigin: "top center",
                  }}
                  className="pointer-events-none hidden lg:block absolute inset-x-0 -bottom-[11px] h-[13px]"
                >
                  {!isFirst && (
                    <span
                      className="pointer-events-none absolute -left-3.5 bottom-[1px] size-3.5"
                      style={{
                        background:
                          "radial-gradient(circle at 0 0, transparent 13.5px, var(--meta-card-bg) 14px)",
                      }}
                    />
                  )}
                  {!isLast && (
                    <span
                      className="pointer-events-none absolute -right-3.5 bottom-[1px] size-3.5"
                      style={{
                        background:
                          "radial-gradient(circle at 100% 0, transparent 13.5px, var(--meta-card-bg) 14px)",
                      }}
                    />
                  )}
                </motion.span>
              )}
            </AnimatePresence>

            <span className="relative z-10 text-[12px] font-bold tracking-tight meta-kpi-card-muted">
              {meta.label}
            </span>

            <div className="relative z-10 mt-2">
              <div className="overflow-hidden">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.p
                    key={formattedValue}
                    initial={
                      reducedMotion
                        ? { opacity: 0.7 }
                        : { opacity: 0, y: 12, scale: 0.97 }
                    }
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={
                      reducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, y: -12, scale: 0.97 }
                    }
                    transition={MOTION_SPRINGS.snappy}
                    className="text-2xl sm:text-[28px] lg:text-[30px] font-extrabold tracking-tight tabular-nums leading-none"
                  >
                    {formattedValue}
                  </motion.p>
                </AnimatePresence>
              </div>

              {showDelta && (
                <span className={`mt-1.5 inline-flex items-center gap-0.5 text-[11px] font-bold tabular-nums ${tone}`}>
                  <DeltaArrow delta={item.delta} />
                  {formatSigned(meta.key, item.delta, currency)}
                </span>
              )}
            </div>
          </motion.button>
        );
      })}
    </motion.div>
  );
}
