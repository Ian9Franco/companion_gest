"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { MOTION_EASING } from "@/lib/motion/presets";
import { ArrowUpRight, AlertTriangle, ChevronDown, Loader2, User } from "lucide-react";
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
import { getMetaChangeEventIso, groupMetaChangesByClientSorted } from "@/lib/meta/structureChangeSort";
import { fetchMetaStructureChangesForToday } from "@/lib/meta/metaStructureChangesQuery";
import { MetaChangeAdsManagerButton } from "@/components/meta/MetaChangeAdsContext";
import { CollapsibleGrid } from "@/components/ui/CollapsibleGrid";
import { ActivityRibbon } from "@/components/ui/ActivityRibbon";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import { TiltHoverCard } from "@/components/ui/TiltHoverCard";

const MAX_ITEMS_PER_CLIENT = 5;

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
  day: "Cada número es el total de un solo día del dossier, contra el día anterior. No es el acumulado de 7 días.",
  week: "Cada número suma los últimos 7 días con datos del dossier, contra los 7 días previos.",
  month: "Cada número suma el mes de la última actualización del dossier, contra el mes anterior.",
};

interface DashboardMetaChangesCardProps {
  clients: Client[];
  clientFilter: string;
  selectedFlavorId: string | null;
}

const DASHBOARD_RIBBON_METRICS: {
  key: DailyKpiKey;
  label: string;
  short: string;
  unit: string;
  accent: string;
}[] = [
  { key: "spend", label: "Gasto Meta", short: "Gasto", unit: "", accent: "#3B82F6" },
  { key: "purchases", label: "Ventas", short: "Ventas", unit: "ventas", accent: "#22C55E" },
  { key: "messages", label: "Mensajes", short: "Msj.", unit: "msj.", accent: "#8B5CF6" },
  { key: "clicks", label: "Tráfico / Clics", short: "Tráfico", unit: "clics", accent: "#0EA5E9" },
  { key: "impressions", label: "Impresiones", short: "Imp.", unit: "imp.", accent: "#6366F1" },
  { key: "reach", label: "Alcance", short: "Alcance", unit: "personas", accent: "#F59E0B" },
];

export function DashboardMetaChangesCard({
  clients,
  clientFilter,
  selectedFlavorId,
}: DashboardMetaChangesCardProps) {
  const [rows, setRows] = useState<MetaStructureChangeRow[]>([]);
  const [kpiDiffs, setKpiDiffs] = useState<ClientDailyKpiDiff[]>([]);
  const [ribbonSeries, setRibbonSeries] = useState<MetaDailyRibbonPoint[]>([]);
  const [ribbonMetric, setRibbonMetric] = useState<DailyKpiKey>("spend");
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(true);
  const [changesOpen, setChangesOpen] = useState(false);
  const [period, setPeriod] = useState<KpiComparePeriod>("day");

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
  const kpiSummary = useMemo(() => {
    if (kpiDiffs.length === 0) return null;
    const currentDate = newestKpiDate(kpiDiffs);
    if (!currentDate) return null;
    const aligned = diffsOnDate(kpiDiffs, currentDate).filter((item) => !item.previousMissing);
    const source = aligned.length > 0 ? aligned : diffsOnDate(kpiDiffs, currentDate);
    const current = sumDailyKpiValues(source.map((item) => item.current));
    const previous = sumDailyKpiValues(source.map((item) => item.previous));
    return {
      currentDate,
      previousDate: source[0]?.previousDate ?? kpiDiffs[0].previousDate,
      currentLabel: source[0]?.currentLabel,
      previousLabel: source[0]?.previousLabel,
      currency: source[0]?.currency ?? kpiDiffs[0].currency,
      deltas: buildDailyKpiDeltas(current, previous),
      alignedCount: source.length,
      staleCount: kpiDiffs.length - diffsOnDate(kpiDiffs, currentDate).length,
    };
  }, [kpiDiffs]);

  const activeRibbonMetric =
    DASHBOARD_RIBBON_METRICS.find((m) => m.key === ribbonMetric) ?? DASHBOARD_RIBBON_METRICS[0];
  const ribbonCurrency = ribbonSeries[ribbonSeries.length - 1]?.currency ?? kpiSummary?.currency ?? "ARS";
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

  const scopeLabel = useMemo(() => {
    if (clientFilter !== "all") {
      return clientMap.get(clientFilter)?.name ?? "Cliente";
    }
    if (kpiDiffs.length === 1) {
      return clientMap.get(kpiDiffs[0].clientId)?.name ?? "Cliente";
    }
    return "Todos los clientes";
  }, [clientFilter, clientMap, kpiDiffs]);

  return (
    <section className="min-w-0 max-w-full rounded-[22px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
      {massDeactivationAnomalies.length > 0 && (
        <div
          role="alert"
          className="keep-light rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2.5 space-y-2"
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
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex items-center gap-2 min-w-0 text-left text-sm font-bold text-[var(--text-primary)] cursor-pointer hover:opacity-80"
        >
          <motion.span
            animate={{ rotate: open ? 0 : -90 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex shrink-0 text-[var(--text-muted)]"
          >
            <ChevronDown className="w-4 h-4" />
          </motion.span>
          <span className="truncate">Meta: {PERIOD_TITLE[period]}</span>
        </button>
        <div className="inline-flex max-w-full overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-0.5 [-webkit-overflow-scrolling:touch]">
          {PERIOD_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={period === option.id}
              onClick={() => setPeriod(option.id)}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                period === option.id
                  ? "bg-[var(--text-primary)] text-[var(--bg-surface)]"
                  : "text-[var(--text-secondary)]"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        {hasSummary && (
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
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

      <p className="text-[11px] text-[var(--text-muted)] -mt-1">
        {PERIOD_HINT[period]}
      </p>

      <CollapsibleGrid open={open} innerClassName="transition-opacity duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)]">
        <div className="space-y-3 pt-0.5">
          {loading ? (
            <div className="flex items-center gap-2 py-2 text-xs text-[var(--text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              Consultando KPIs diarios de Meta...
            </div>
          ) : (
            <>
              {kpiSummary ? (
                <div className="space-y-2">
                  <motion.p
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, ease: MOTION_EASING.editorial }}
                    className="text-[11px] font-bold text-[var(--text-primary)]"
                  >
                    {scopeLabel}
                    <span className="ml-1.5 font-semibold text-[var(--text-muted)]">
                      {kpiSummary.currentLabel ?? formatDayLabel(kpiSummary.currentDate)} vs {kpiSummary.previousLabel ?? formatDayLabel(kpiSummary.previousDate)}
                    </span>
                  </motion.p>
                  {clientFilter === "all" && kpiSummary.staleCount > 0 ? (
                    <p className="text-[10px] text-[var(--text-muted)]">
                      El total suma solo clientes con datos del {kpiSummary.currentLabel ?? formatDayLabel(kpiSummary.currentDate)}.
                      {" "}
                      {kpiSummary.staleCount} {kpiSummary.staleCount === 1 ? "cliente tiene" : "clientes tienen"} una actualización más vieja y quedan abajo con su propia fecha.
                    </p>
                  ) : null}
                  <KpiDeltaGrid
                    deltas={kpiSummary.deltas}
                    currency={kpiSummary.currency}
                    previousMissing={kpiDiffs.length === 1 && kpiDiffs[0].previousMissing}
                  />
                  {ribbonData.length > 0 && (
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55 p-3.5">
                      <ActivityRibbon
                        embedded
                        data={ribbonData}
                        label={`${activeRibbonMetric.label} · ${scopeLabel}`}
                        unit={ribbonMetric === "spend" ? ribbonCurrency : activeRibbonMetric.unit}
                        color={activeRibbonMetric.accent}
                        height={118}
                        formatValue={(n) => formatKpiValue(ribbonMetric, n, ribbonCurrency)}
                        headerRight={
                          <div className="inline-flex flex-wrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-0.5 text-[10px] font-bold">
                            {DASHBOARD_RIBBON_METRICS.map((m) => (
                              <button
                                key={m.key}
                                type="button"
                                aria-pressed={ribbonMetric === m.key}
                                onClick={() => setRibbonMetric(m.key)}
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
                  {clientFilter === "all" && kpiDiffs.length > 1 ? (
                    <ClientKpiTable diffs={kpiDiffs} clientMap={clientMap} />
                  ) : null}
                  <p className="text-[10px] text-[var(--text-muted)]">
                    Seguidores se suman cuando exista un historial diario de Instagram.
                  </p>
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
                className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--text-secondary)] cursor-pointer"
              >
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${changesOpen ? "" : "-rotate-90"}`} />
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
                                  <MetaChangeAdsManagerButton clients={clients} clientId={cId} row={item} />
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

function deltaClass(delta: number): string {
  if (delta > 0) return "dashboard-kpi-delta--up";
  if (delta < 0) return "dashboard-kpi-delta--down";
  return "text-[var(--text-muted)]";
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
  const [sortCol, setSortCol] = useState<SortColumn>("clicks");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
  const [sortBy, setSortBy] = useState<"delta" | "current">("delta");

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
        // Sin datos anteriores siempre va al final cuando ordenamos por subida/bajada.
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

  const indicator = (col: SortColumn) =>
    sortCol === col ? (sortDir === "desc" ? " ▼" : " ▲") : "";

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-end gap-1.5 pr-1 text-[10px]">
        <span className="font-semibold text-[var(--text-muted)]">Ordenar métricas por:</span>
        <button
          type="button"
          onClick={() => setSortBy("delta")}
          className={`rounded-full px-2 py-0.5 font-bold border cursor-pointer transition-colors ${
            sortBy === "delta"
              ? "bg-[var(--text-primary)] text-[var(--bg-surface)] border-transparent"
              : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
          }`}
        >
          Subida vs ant.
        </button>
        <button
          type="button"
          onClick={() => setSortBy("current")}
          className={`rounded-full px-2 py-0.5 font-bold border cursor-pointer transition-colors ${
            sortBy === "current"
              ? "bg-[var(--text-primary)] text-[var(--bg-surface)] border-transparent"
              : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
          }`}
        >
          Valor total
        </button>
      </div>

      <div className="max-h-72 max-w-full min-w-0 overflow-auto overscroll-x-contain rounded-xl border border-[var(--border-subtle)] [-webkit-overflow-scrolling:touch]">
        <table className="w-max min-w-full border-collapse text-left">
          <thead className="sticky top-0 z-10 bg-[var(--bg-surface)] text-[9px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            <tr>
              {(
                [
                  ["client", "Cliente", "px-2.5"],
                  ["date", "Día", "px-2"],
                  ["purchases", "Ventas", "px-2"],
                  ["messages", "Mensajes", "px-2"],
                  ["clicks", "Tráfico", "px-2"],
                  ["spend", "Gasto", "px-2"],
                ] as const
              ).map(([col, label, pad]) => (
                <th key={col} className={`${pad} py-1.5 font-bold`}>
                  <button
                    type="button"
                    onClick={() => toggleSort(col)}
                    className={`cursor-pointer uppercase hover:text-[var(--text-primary)] transition-colors ${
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
            {sortedDiffs.map((diff) => {
              const client = clientMap.get(diff.clientId);
              const byKey = Object.fromEntries(diff.deltas.map((item) => [item.key, item]));
              return (
                <tr
                  key={diff.clientId}
                  {...edgeLightProps()}
                  className="ui-edge-light border-t border-[var(--border-subtle)] transition-colors hover:bg-[var(--bg-muted)]/40"
                >
                <td className="px-2.5 py-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-[var(--text-primary)]">
                      {client?.name ?? "Cliente"}
                    </span>
                    {client ? (
                      <Link
                        href={`/clients/${client.id}?tab=marketing`}
                        className="link-accent-alt shrink-0 text-[10px] font-bold"
                      >
                        Dossier
                      </Link>
                    ) : null}
                  </div>
                </td>
                <td className="px-2 py-1.5 text-[10px] font-semibold tabular-nums text-[var(--text-muted)] whitespace-nowrap">
                  {diff.currentLabel ?? formatDayLabel(diff.currentDate)}
                </td>
                {(["purchases", "messages", "clicks", "spend"] as const).map((key) => {
                  const item = byKey[key];
                  return (
                    <td key={key} className="px-2 py-1.5 tabular-nums">
                      <div className="text-xs font-extrabold text-[var(--text-primary)]">
                        {formatKpiValue(key, item.current, diff.currency)}
                      </div>
                      <div className={`text-[10px] font-bold ${diff.previousMissing ? "text-[var(--text-muted)]" : deltaClass(item.delta)}`}>
                        {diff.previousMissing ? "sin ant." : formatSigned(key, item.delta, diff.currency)}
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

function KpiDeltaGrid({
  deltas,
  currency,
  compact = false,
  previousMissing = false,
}: {
  deltas: DailyKpiDelta[];
  currency: string;
  compact?: boolean;
  previousMissing?: boolean;
}) {
  const reducedMotion = useReducedMotion();
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: reducedMotion ? 0 : 0.045 } },
      }}
      className={`grid min-w-0 max-w-full gap-1.5 py-1 ${compact ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-6"}`}
    >
      {deltas.map((item) => {
        const up = item.delta > 0;
        const down = item.delta < 0;
        const sign = up ? "+" : "";
        return (
          <motion.div
            key={item.key}
            variants={{
              hidden: reducedMotion ? { opacity: 1 } : { opacity: 0, y: 8, scale: 0.98 },
              visible: {
                opacity: 1,
                y: 0,
                scale: 1,
                transition: { duration: 0.28, ease: MOTION_EASING.editorial },
              },
            }}
          >
          <TiltHoverCard
            className={`dashboard-kpi-tile rounded-xl border px-2.5 py-2 ${
              up ? "dashboard-kpi-tile--up" : down ? "dashboard-kpi-tile--down" : ""
            }`}
          >
            <p className="text-[9px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              {item.label}
            </p>
            <motion.p
              initial={reducedMotion ? false : { opacity: 0.4 }}
              animate={{ opacity: 1 }}
              className="text-[15px] font-extrabold tabular-nums text-[var(--text-primary)]"
            >
              {formatKpiValue(item.key, item.current, currency)}
            </motion.p>
            <p className="text-[10px] font-semibold tabular-nums text-[var(--text-muted)]">
              {previousMissing ? "Sin dato del período anterior" : `Anterior: ${formatKpiValue(item.key, item.previous, currency)}`}
            </p>
            <motion.p
              initial={reducedMotion ? false : { opacity: 0, y: 3 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: 0.08, ease: MOTION_EASING.editorial }}
              className={`dashboard-kpi-delta text-[10px] font-bold tabular-nums ${
                up ? "dashboard-kpi-delta--up" : down ? "dashboard-kpi-delta--down" : "text-[var(--text-muted)]"
              }`}
            >
              {previousMissing ? "Sin comparación" : `${sign}${formatKpiValue(item.key, item.delta, currency)} vs ant.`}
            </motion.p>
          </TiltHoverCard>
          </motion.div>
        );
      })}
    </motion.div>
  );
}