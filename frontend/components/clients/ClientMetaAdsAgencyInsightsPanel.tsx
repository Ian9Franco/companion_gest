"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CalendarRange,
  ExternalLink,
  Gauge,
  Layers,
  Loader2,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import {
  buildMetaAdAccountCampaignsUrl,
  buildMetaAdsManagerUrl,
} from "@/lib/meta/adsManagerUrl";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { META_SYNCED_EVENT, readMetaCache, writeMetaCache } from "@/lib/meta/metaCache";
import type { ClientDossier } from "@/lib/types";
import {
  computeBudgetPacing,
  parseMarketingBudgetFromDossier,
  type BudgetPacingSummary,
} from "@/lib/meta/budgetPacing";
import {
  aggregateAccountMetricRows,
  buildPeriodDelta,
  costPerResult,
  formatDeltaBadge,
  rollupByObjective,
} from "@/lib/meta/metricsCompare";
import type { StoredPlacementRow } from "@/lib/meta/placementBreakdown";
import {
  describeAdEffectiveStatus,
  describeAccountStatus,
  healthSeverityFromStatus,
  type MetaAccountHealthSnapshot,
  type MetaAlertItem,
} from "@/lib/meta/healthAlerts";

type LinkRow = {
  id: string;
  external_account_id: string | null;
  account_health: MetaAccountHealthSnapshot | null;
  meta_alerts: MetaAlertItem[] | null;
  placement_insights: StoredPlacementRow[] | null;
};

type DailyRow = {
  metric_date: string;
  spend: number;
  currency: string;
  impressions: number;
  clicks: number;
  results: number | null;
  frequency: number | null;
  roas: number | null;
  purchase_value: number | null;
};

type EntityRow = {
  entity_id: string;
  metric_date: string;
  spend: number;
  results: number;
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

function DeltaPill({ pct }: { pct: number | null }) {
  if (pct == null) {
    return (
      <span className="text-[10px] font-bold text-[var(--text-muted)] tabular-nums">—</span>
    );
  }
  const up = pct > 0;
  const down = pct < 0;
  const tone = up
    ? "meta-insights-delta-up"
    : down
      ? "meta-insights-delta-down"
      : "meta-insights-delta-flat";
  return (
    <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${tone}`}>
      {formatDeltaBadge(pct)}
    </span>
  );
}

function pacingLabel(status: BudgetPacingSummary["status"]): string {
  if (status === "on_track") return "En ritmo";
  if (status === "overspending") return "Por encima";
  if (status === "underspending") return "Por debajo";
  return "Sin referencia";
}

function pacingColor(status: BudgetPacingSummary["status"]): string {
  if (status === "on_track") return "#22C55E";
  if (status === "overspending") return "#EF4444";
  if (status === "underspending") return "#F59E0B";
  return "#9CA3AF";
}

interface Props {
  clientId: string;
  dossier: ClientDossier;
}

export function ClientMetaAdsAgencyInsightsPanel({ clientId, dossier }: Props) {
  const [loading, setLoading] = useState(true);
  const [hasLinks, setHasLinks] = useState(false);
  const [links, setLinks] = useState<LinkRow[]>([]);
  const [dailyRows, setDailyRows] = useState<DailyRow[]>([]);
  const [entityRows, setEntityRows] = useState<EntityRow[]>([]);

  const load = useCallback(async (forceRefresh = false) => {
    const cacheKey = `agency:${clientId}`;
    if (!forceRefresh) {
      const cached = readMetaCache<{
        hasLinks: boolean;
        links: LinkRow[];
        dailyRows: DailyRow[];
        entityRows: EntityRow[];
      }>(cacheKey);
      if (cached) {
        setHasLinks(cached.hasLinks);
        setLinks(cached.links);
        setDailyRows(cached.dailyRows);
        setEntityRows(cached.entityRows);
        setLoading(false);
        return;
      }
    }

    if (!isSupabaseConfigured()) {
      setLoading(false);
      setHasLinks(false);
      return;
    }
    const supabase = getSupabaseClient();
    if (!supabase) {
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const now = new Date();
      const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      const fourteenDaysAgo = new Date(now);
      fourteenDaysAgo.setUTCDate(fourteenDaysAgo.getUTCDate() - 13);
      const since = monthStart < fourteenDaysAgo ? monthStart : fourteenDaysAgo;
      const sinceStr = since.toISOString().slice(0, 10);

      const { data: linkRows } = await supabase
        .from("client_ad_account_links")
        .select("id, external_account_id, account_health, meta_alerts, placement_insights")
        .eq("client_id", clientId)
        .eq("source", "meta")
        .eq("active", true);

      const activeLinks = linkRows ?? [];
      setHasLinks(activeLinks.length > 0);
      setLinks(
        activeLinks.map((l) => ({
          id: l.id as string,
          external_account_id: (l.external_account_id as string | null) ?? null,
          account_health: (l.account_health as MetaAccountHealthSnapshot) ?? null,
          meta_alerts: (l.meta_alerts as MetaAlertItem[]) ?? null,
          placement_insights: (l.placement_insights as StoredPlacementRow[]) ?? null,
        })),
      );

      if (!activeLinks.length) {
        setDailyRows([]);
        setEntityRows([]);
        writeMetaCache(cacheKey, { hasLinks: false, links: [], dailyRows: [], entityRows: [] });
        return;
      }

      const [{ data: metrics }, { data: entity }] = await Promise.all([
        supabase
          .from("client_ad_metrics_daily")
          .select(
            "metric_date,spend,currency,impressions,clicks,results,frequency,roas,purchase_value",
          )
          .eq("client_id", clientId)
          .eq("source", "meta")
          .gte("metric_date", sinceStr)
          .order("metric_date", { ascending: true }),
        supabase
          .from("client_ad_entity_metrics_daily")
          .select("entity_id,metric_date,spend,results")
          .eq("client_id", clientId)
          .eq("source", "meta")
          .eq("entity_level", "ad")
          .gte("metric_date", sinceStr),
      ]);

      const byDate = new Map<string, DailyRow>();
      for (const m of metrics ?? []) {
        const key = m.metric_date as string;
        const prev = byDate.get(key);
        const spend = Number(m.spend ?? 0);
        if (!prev) {
          byDate.set(key, {
            metric_date: key,
            spend,
            currency: String(m.currency || "USD"),
            impressions: Number(m.impressions ?? 0),
            clicks: Number(m.clicks ?? 0),
            results: m.results != null ? Number(m.results) : 0,
            frequency: m.frequency != null ? Number(m.frequency) : null,
            roas: m.roas != null ? Number(m.roas) : null,
            purchase_value: m.purchase_value != null ? Number(m.purchase_value) : null,
          });
        } else {
          prev.spend += spend;
          prev.impressions += Number(m.impressions ?? 0);
          prev.clicks += Number(m.clicks ?? 0);
          prev.results = (prev.results ?? 0) + Number(m.results ?? 0);
        }
      }
      const mergedDaily = [...byDate.values()].sort((a, b) =>
        a.metric_date.localeCompare(b.metric_date),
      );

      setDailyRows(mergedDaily);
      setEntityRows(
        (entity ?? []).map((e) => ({
          entity_id: String(e.entity_id),
          metric_date: String(e.metric_date),
          spend: Number(e.spend ?? 0),
          results: Number(e.results ?? 0),
        })),
      );

      writeMetaCache(cacheKey, {
        hasLinks: true,
        links: activeLinks.map((l) => ({
          id: l.id as string,
          account_health: (l.account_health as MetaAccountHealthSnapshot) ?? null,
          meta_alerts: (l.meta_alerts as MetaAlertItem[]) ?? null,
          placement_insights: (l.placement_insights as StoredPlacementRow[]) ?? null,
        })),
        dailyRows: mergedDaily,
        entityRows: (entity ?? []).map((e) => ({
          entity_id: String(e.entity_id),
          metric_date: String(e.metric_date),
          spend: Number(e.spend ?? 0),
          results: Number(e.results ?? 0),
        })),
      });
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    queueMicrotask(() => void load());
    const onSynced = (e: Event) => {
      const detail = (e as CustomEvent<{ clientId?: string }>).detail;
      if (!detail?.clientId || detail.clientId === clientId) void load(true);
    };
    window.addEventListener(META_SYNCED_EVENT, onSynced);
    return () => window.removeEventListener(META_SYNCED_EVENT, onSynced);
  }, [load, clientId]);

  const health = useMemo(() => {
    const statuses = links.map((l) => l.account_health?.account_status);
    const worst = statuses.some((s) => healthSeverityFromStatus(s) === "bad")
      ? "bad"
      : statuses.some((s) => healthSeverityFromStatus(s) === "warn")
        ? "warn"
        : "ok";
    const alerts = links.flatMap((l) => l.meta_alerts ?? []);
    return { worst, alerts };
  }, [links]);

  const pop = useMemo(() => {
    if (dailyRows.length < 2) return null;
    const sorted = [...dailyRows].sort((a, b) => a.metric_date.localeCompare(b.metric_date));
    const current = sorted.slice(-7);
    const previous = sorted.slice(-14, -7);
    if (!current.length) return null;
    const cur = aggregateAccountMetricRows(current);
    const prev = aggregateAccountMetricRows(previous);
    const curCpa = costPerResult(cur.spend, cur.results);
    const prevCpa = costPerResult(prev.spend, prev.results);
    return {
      currency: current[0]?.currency ?? "USD",
      spend: buildPeriodDelta(cur.spend, prev.spend),
      results: buildPeriodDelta(cur.results, prev.results),
      ctr: buildPeriodDelta(cur.ctr, prev.ctr),
      frequency: buildPeriodDelta(cur.frequency ?? 0, prev.frequency ?? 0),
      roas: buildPeriodDelta(cur.roas ?? 0, prev.roas ?? 0),
      cpa: buildPeriodDelta(curCpa ?? 0, prevCpa ?? 0),
    };
  }, [dailyRows]);

  const pacing = useMemo((): BudgetPacingSummary | null => {
    const budget = parseMarketingBudgetFromDossier(dossier);
    if (!budget) return null;
    const now = new Date();
    const monthPrefix = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
    const mtd = dailyRows.filter((r) => r.metric_date.startsWith(monthPrefix));
    const mtdSpend = mtd.reduce((s, r) => s + r.spend, 0);
    const currency = mtd[0]?.currency ?? dailyRows.at(-1)?.currency ?? budget.currency;
    return computeBudgetPacing(budget, mtdSpend, currency, now);
  }, [dossier, dailyRows]);

  const objectiveRows = useMemo(() => {
    const campaigns = (dossier.activeCampaigns ?? []).filter((c) => c.channel === "Meta Ads");
    const adToCampaign = new Map<string, { campaignExternalId: string; objective?: string }>();
    for (const c of campaigns) {
      if (!c.externalId) continue;
      for (const as of c.adSets ?? []) {
        for (const ad of as.ads ?? []) {
          if (ad.externalId) {
            adToCampaign.set(ad.externalId, {
              campaignExternalId: c.externalId,
              objective: c.objective,
            });
          }
        }
      }
    }

    const sorted = [...dailyRows].sort((a, b) => a.metric_date.localeCompare(b.metric_date));
    const curDates = new Set(sorted.slice(-7).map((r) => r.metric_date));
    const prevDates = new Set(sorted.slice(-14, -7).map((r) => r.metric_date));

    const curByCamp = new Map<string, number>();
    const prevByCamp = new Map<string, number>();
    const spendByCamp = new Map<string, number>();

    for (const row of entityRows) {
      const map = adToCampaign.get(row.entity_id);
      if (!map) continue;
      const id = map.campaignExternalId;
      if (curDates.has(row.metric_date)) {
        curByCamp.set(id, (curByCamp.get(id) ?? 0) + row.results);
        spendByCamp.set(id, (spendByCamp.get(id) ?? 0) + row.spend);
      }
      if (prevDates.has(row.metric_date)) {
        prevByCamp.set(id, (prevByCamp.get(id) ?? 0) + row.results);
      }
    }

    return rollupByObjective(campaigns, curByCamp, prevByCamp, spendByCamp).slice(0, 6);
  }, [dossier.activeCampaigns, dailyRows, entityRows]);

  const placements = useMemo(() => {
    const rows = links.flatMap((l) => l.placement_insights ?? []);
    return rows.sort((a, b) => b.spend - a.spend).slice(0, 8);
  }, [links]);

  const maxPlacementSpend = Math.max(1, ...placements.map((p) => p.spend));

  if (loading) {
    return (
      <div className="rounded-[24px] ui-panel p-5 text-xs text-[var(--text-muted)] flex items-center gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Cargando insights Meta…
      </div>
    );
  }

  if (!hasLinks) return null;

  const healthColor =
    health.worst === "bad" ? "#EF4444" : health.worst === "warn" ? "#F59E0B" : "#22C55E";

  return (
    <div className="rounded-[24px] ui-panel p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
          <Gauge className="w-3.5 h-3.5 text-[#8B5CF6]" />
          Insights Meta (agencia)
        </h2>
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide border"
          style={{ borderColor: healthColor, color: healthColor }}
        >
          <ShieldCheck className="w-3 h-3" />
          Salud cuenta
        </span>
      </div>

      {links.length > 0 && (
        <div className="flex flex-wrap gap-2 text-[11px]">
          {links.map((l) => {
            const st = l.account_health?.account_status;
            const sev = healthSeverityFromStatus(st);
            return (
              <span
                key={l.id}
                className={`meta-insights-chip text-[11px] ${
                  sev === "bad"
                    ? "meta-insights-chip--bad"
                    : sev === "warn"
                      ? "meta-insights-chip--warn"
                      : "meta-insights-chip--ok"
                }`}
              >
                {describeAccountStatus(st)}
                {l.account_health?.currency ? ` · ${l.account_health.currency}` : ""}
              </span>
            );
          })}
        </div>
      )}

      {health.alerts.length > 0 && (
        <AlertsBlock
          alerts={health.alerts}
          adAccountId={links[0]?.external_account_id ?? null}
        />
      )}

      <PacingBlock pacing={pacing} />

      {pop && (
        <section className="space-y-2.5">
          <h3 className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-[#8B5CF6]" /> 7d vs 7d anterior (desde cache Supabase)
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {[
              { label: "Gasto", delta: pop.spend, fmt: (n: number) => formatMoney(n, pop.currency) },
              { label: "Resultados", delta: pop.results, fmt: (n: number) => n.toLocaleString("es-AR") },
              { label: "CTR %", delta: pop.ctr, fmt: (n: number) => `${n.toFixed(2)}%` },
              { label: "Freq.", delta: pop.frequency, fmt: (n: number) => n.toFixed(2) },
              { label: "ROAS", delta: pop.roas, fmt: (n: number) => n.toFixed(2) },
              { label: "CPA/CPL", delta: pop.cpa, fmt: (n: number) => formatMoney(n, pop.currency) },
            ].map((row, idx) => (
              <motion.div
                key={row.label}
                initial={{ opacity: 0, y: 6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.22, delay: idx * 0.03, ease: [0.22, 1, 0.36, 1] }}
                {...edgeLightProps()}
                className="ui-edge-light ui-selectable-surface group rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 backdrop-blur-md px-3 py-2.5 space-y-1 shadow-xs motion-safe:transition-transform duration-200 ease-out motion-safe:hover:-translate-y-0.5"
              >
                <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  {row.label}
                </p>
                <div className="flex items-end justify-between gap-1.5">
                  <p className="text-sm font-extrabold text-[var(--text-primary)] tabular-nums truncate">
                    {row.fmt(row.delta.current)}
                  </p>
                  <DeltaPill pct={row.delta.pctChange} />
                </div>
              </motion.div>
            ))}
          </div>
        </section>
      )}

      {objectiveRows.length > 0 && (() => {
        const maxObjSpend = Math.max(1, ...objectiveRows.map((r) => r.spend));
        return (
          <section className="space-y-2.5">
            <h3 className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Resultados por objetivo (7d)
            </h3>
            <div className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/75 backdrop-blur-md">
              <table className="min-w-full text-[11px]">
                <thead className="bg-[var(--bg-muted)]/60 text-[var(--text-muted)] uppercase text-[9px] tracking-wider">
                  <tr>
                    <th className="text-left px-3 py-2">Objetivo</th>
                    <th className="text-right px-3 py-2">Gasto</th>
                    <th className="text-right px-3 py-2">Resultados</th>
                    <th className="text-right px-3 py-2">Δ 7d</th>
                  </tr>
                </thead>
                <tbody>
                  {objectiveRows.map((r, idx) => {
                    const d = buildPeriodDelta(r.currentResults, r.previousResults);
                    const pct = Math.max(4, Math.round((r.spend / maxObjSpend) * 100));
                    return (
                      <motion.tr
                        key={r.objectiveKey}
                        initial={{ opacity: 0, x: -4 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.2, delay: idx * 0.03, ease: [0.22, 1, 0.36, 1] }}
                        className="border-t border-[var(--border-subtle)] transition-colors hover:bg-[var(--bg-muted)]/45"
                      >
                        <td className="px-3 py-2.5 font-semibold min-w-[160px]">
                          <p className="text-[var(--text-primary)]">{r.label}</p>
                          <div className="mt-1 h-1.5 w-full max-w-[180px] overflow-hidden rounded-full bg-[var(--bg-muted)]">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${pct}%` }}
                              transition={{ duration: 0.45, delay: idx * 0.04, ease: [0.22, 1, 0.36, 1] }}
                              className="h-full rounded-full"
                              style={{
                                background: "linear-gradient(90deg, #8B5CF6 0%, #3B82F6 100%)",
                              }}
                            />
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums text-[var(--text-primary)]">
                          {formatMoney(r.spend, pop?.currency ?? "USD")}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold tabular-nums text-[var(--text-primary)]">
                          {r.results.toLocaleString("es-AR")}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          <DeltaPill pct={d.pctChange} />
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        );
      })()}

      {placements.length > 0 && (
        <section className="space-y-2.5">
          <h3 className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#3B82F6]" /> Ubicaciones (últimos 7d)
          </h3>
          <div className="space-y-2">
            {placements.map((p, idx) => (
              <div key={p.key} className="flex items-center gap-2.5 text-[11px] group">
                <span className="w-36 shrink-0 font-semibold truncate text-[var(--text-primary)]">
                  {p.label}
                </span>
                <div className="flex-1 h-2 rounded-full bg-[var(--bg-muted)] overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.max(4, (p.spend / maxPlacementSpend) * 100)}%` }}
                    transition={{ duration: 0.45, delay: idx * 0.03, ease: [0.22, 1, 0.36, 1] }}
                    className="h-full rounded-full"
                    style={{
                      background: "linear-gradient(90deg, #3B82F6 0%, #38BDF8 100%)",
                    }}
                  />
                </div>
                <span className="w-20 text-right tabular-nums font-mono font-bold text-[10px] text-[var(--text-primary)]">
                  {formatMoney(p.spend, pop?.currency ?? "USD")}
                </span>
                <span className="w-12 text-right tabular-nums text-[10px] text-[var(--text-muted)]">
                  {p.ctr.toFixed(2)}%
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function AlertsBlock({
  alerts,
  adAccountId,
}: {
  alerts: MetaAlertItem[];
  adAccountId?: string | null;
}) {
  // Normalizamos gravedad: si un anuncio/campaña/conjunto está pausado/archivado/desactivado,
  // se sigue mostrando pero con gravedad baja ("info").
  const normalized = alerts.map((a) => {
    const text = `${a.title} ${a.detail ?? ""}`.toLowerCase();
    const isInactive =
      text.includes("pausad") ||
      text.includes("desactiv") ||
      text.includes("archivad") ||
      text.includes("eliminad") ||
      text.includes("paused") ||
      text.includes("archived");
    const effectiveSeverity: MetaAlertItem["severity"] =
      isInactive && a.severity !== "critical" ? "info" : a.severity;
    const suggestion =
      effectiveSeverity === "critical"
        ? "Acción urgente: revisar/apelar en Ads Manager"
        : isInactive
          ? "Sugerencia: ignorar si la pieza ya no está activa"
          : a.kind === "pending_review"
            ? "Sugerencia: aguardar revisión de Meta"
            : "Sugerencia: revisar entrega o ignorar si está en prueba";
    return { ...a, effectiveSeverity, isInactive, suggestion };
  });

  const criticalCount = normalized.filter((a) => a.effectiveSeverity === "critical").length;
  const warningCount = normalized.filter((a) => a.effectiveSeverity === "warning").length;
  const infoCount = normalized.filter((a) => a.effectiveSeverity === "info").length;
  const hasCritical = criticalCount > 0;

  const [expanded, setExpanded] = useState(hasCritical);
  const prevCriticalSigRef = React.useRef(
    normalized
      .filter((a) => a.effectiveSeverity === "critical")
      .map((a) => a.id)
      .join(","),
  );

  // Si aparece una nueva alerta crítica tras una sincronización, desplegamos automáticamente.
  useEffect(() => {
    const nextSig = normalized
      .filter((a) => a.effectiveSeverity === "critical")
      .map((a) => a.id)
      .join(",");
    if (nextSig && nextSig !== prevCriticalSigRef.current) {
      setExpanded(true);
    }
    prevCriticalSigRef.current = nextSig;
  }, [normalized]);

  const sorted = [...normalized].sort((a, b) => {
    const rank = { critical: 0, warning: 1, info: 2 };
    return rank[a.effectiveSeverity] - rank[b.effectiveSeverity];
  });
  const top = sorted.slice(0, 12);

  return (
    <section
      className={`rounded-2xl border p-3.5 space-y-2 ${
        hasCritical
          ? "border-rose-500/40 bg-rose-500/10"
          : warningCount > 0
            ? "border-amber-500/35 bg-amber-500/10"
            : "border-[var(--border-subtle)] bg-[var(--bg-muted)]/40"
      }`}
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="w-full flex flex-wrap items-center justify-between gap-2 text-left cursor-pointer"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`text-[10px] font-extrabold uppercase tracking-wider flex items-center gap-1 ${
              hasCritical
                ? "text-rose-500"
                : warningCount > 0
                  ? "text-amber-500"
                  : "text-[var(--text-secondary)]"
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> Alertas ({normalized.length})
          </span>
          {criticalCount > 0 && (
            <span className="rounded-full bg-rose-500/20 text-rose-400 px-2 py-0.5 text-[9.5px] font-bold">
              {criticalCount} crítica{criticalCount === 1 ? "" : "s"}
            </span>
          )}
          {warningCount > 0 && (
            <span className="rounded-full bg-amber-500/20 text-amber-400 px-2 py-0.5 text-[9.5px] font-bold">
              {warningCount} media{warningCount === 1 ? "" : "s"}
            </span>
          )}
          {infoCount > 0 && (
            <span className="rounded-full bg-sky-500/15 text-sky-400 px-2 py-0.5 text-[9.5px] font-bold">
              {infoCount} baja{infoCount === 1 ? "" : "s"}
            </span>
          )}
        </div>
        <span className="text-[10px] font-bold text-[var(--text-muted)]">
          {expanded ? "Ocultar" : "Ver detalle"}
        </span>
      </button>

      {expanded && (
        <ul className="space-y-1.5 text-[11px] pt-1 border-t border-[var(--border-subtle)]/50">
          {top.map((a) => {
            const detailText =
              a.detail &&
              (a.detail === "WITH ISSUES" ||
                a.detail === "DISAPPROVED" ||
                a.detail === "PENDING REVIEW")
                ? describeAdEffectiveStatus(a.detail.replace(/ /g, "_"))
                : a.detail;
            const badgeStyle =
              a.effectiveSeverity === "critical"
                ? "bg-rose-500/20 text-rose-400 border-rose-500/30"
                : a.effectiveSeverity === "warning"
                  ? "bg-amber-500/20 text-amber-400 border-amber-500/30"
                  : "bg-sky-500/15 text-sky-400 border-sky-500/25";
            const badgeLabel =
              a.effectiveSeverity === "critical"
                ? "Alta"
                : a.effectiveSeverity === "warning"
                  ? "Media"
                  : a.isInactive
                    ? "Baja · off"
                    : "Baja";
            const adsManagerUrl =
              a.entityId && adAccountId
                ? buildMetaAdsManagerUrl({
                    adAccountId,
                    entityId: a.entityId,
                    entityLevel: "ad",
                  }) ?? buildMetaAdAccountCampaignsUrl(adAccountId)
                : buildMetaAdAccountCampaignsUrl(adAccountId);
            return (
              <li
                key={a.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-2.5 py-2 flex items-start justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full border px-1.5 py-px text-[9px] font-bold uppercase ${badgeStyle}`}
                    >
                      {badgeLabel}
                    </span>
                    <span className="font-bold text-[var(--text-primary)]">{a.title}</span>
                  </div>
                  {detailText && (
                    <p className="text-[10.5px] text-[var(--text-secondary)]">{detailText}</p>
                  )}
                  <p className="text-[10px] font-medium text-[var(--text-muted)]">
                    {a.suggestion}
                  </p>
                </div>
                {adsManagerUrl && (
                  <a
                    href={adsManagerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Abrir anuncio en Meta Ads Manager"
                    className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[10px] font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    <span>Ads Manager</span>
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function PacingBlock({ pacing }: { pacing: BudgetPacingSummary | null }) {
  if (!pacing) {
    return (
      <section className="rounded-xl border border-dashed border-[var(--border-subtle)] px-3 py-2.5 text-[11px] text-[var(--text-muted)] flex items-center gap-2">
        <CalendarRange className="w-3.5 h-3.5" />
        Sin presupuesto configurado — definí presupuesto en la ficha o en marketing budget.
      </section>
    );
  }
  const color = pacingColor(pacing.status);
  return (
    <section className="rounded-xl border border-[var(--border-subtle)] p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
          Ritmo presupuesto mensual
        </p>
        <span className="text-[10px] font-extrabold uppercase" style={{ color }}>
          {pacingLabel(pacing.status)}
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
        <div>
          <p className="text-[9px] uppercase text-[var(--text-muted)]">MTD gastado</p>
          <p className="font-extrabold tabular-nums">
            {formatMoney(pacing.mtdSpend, pacing.spendCurrency)} ({pacing.spendPctOfBudget.toFixed(0)}%)
          </p>
        </div>
        <div>
          <p className="text-[9px] uppercase text-[var(--text-muted)]">Mes transcurrido</p>
          <p className="font-extrabold tabular-nums">{pacing.monthElapsedPct.toFixed(0)}%</p>
        </div>
        <div>
          <p className="text-[9px] uppercase text-[var(--text-muted)]">Ritmo diario</p>
          <p className="font-extrabold tabular-nums">
            {formatMoney(pacing.dailyRunRate, pacing.spendCurrency)}
          </p>
        </div>
        <div>
          <p className="text-[9px] uppercase text-[var(--text-muted)]">Proyección fin de mes</p>
          <p className="font-extrabold tabular-nums">
            {formatMoney(pacing.projectedMonthSpend, pacing.spendCurrency)}
          </p>
        </div>
      </div>
    </section>
  );
}