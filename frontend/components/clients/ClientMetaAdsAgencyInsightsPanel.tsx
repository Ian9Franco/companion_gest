"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarRange,
  Gauge,
  Layers,
  Loader2,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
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
  describeAccountStatus,
  healthSeverityFromStatus,
  type MetaAccountHealthSnapshot,
  type MetaAlertItem,
} from "@/lib/meta/healthAlerts";

type LinkRow = {
  id: string;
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
  const color = up ? "text-emerald-600 bg-emerald-50" : down ? "text-rose-600 bg-rose-50" : "text-[var(--text-muted)] bg-[var(--bg-muted)]";
  return (
    <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${color}`}>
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
      const since = new Date();
      since.setUTCDate(since.getUTCDate() - 13);
      const sinceStr = since.toISOString().slice(0, 10);

      const { data: linkRows } = await supabase
        .from("client_ad_account_links")
        .select("id, account_health, meta_alerts, placement_insights")
        .eq("client_id", clientId)
        .eq("source", "meta")
        .eq("active", true);

      const activeLinks = linkRows ?? [];
      setHasLinks(activeLinks.length > 0);
      setLinks(
        activeLinks.map((l) => ({
          id: l.id as string,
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
      <div className="rounded-[24px] ui-panel p-5 text-xs text-[#9A968E] flex items-center gap-2">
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
                className={`rounded-lg border px-2.5 py-1 font-semibold ${
                  sev === "bad"
                    ? "border-rose-200 bg-rose-50 text-rose-800"
                    : sev === "warn"
                      ? "border-amber-200 bg-amber-50 text-amber-900"
                      : "border-emerald-200 bg-emerald-50 text-emerald-900"
                }`}
              >
                {describeAccountStatus(st)}
                {l.account_health?.currency ? ` · ${l.account_health.currency}` : ""}
              </span>
            );
          })}
        </div>
      )}

      {health.alerts.length > 0 && <AlertsBlock alerts={health.alerts} />}

      <PacingBlock pacing={pacing} />

      {pop && (
        <section className="space-y-2">
          <h3 className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1">
            <TrendingUp className="w-3 h-3" /> 7d vs 7d anterior (desde cache Supabase)
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {[
              { label: "Gasto", delta: pop.spend, fmt: (n: number) => formatMoney(n, pop.currency) },
              { label: "Resultados", delta: pop.results, fmt: (n: number) => n.toLocaleString("es-AR") },
              { label: "CTR %", delta: pop.ctr, fmt: (n: number) => `${n.toFixed(2)}%` },
              { label: "Freq.", delta: pop.frequency, fmt: (n: number) => n.toFixed(2) },
              { label: "ROAS", delta: pop.roas, fmt: (n: number) => n.toFixed(2) },
              { label: "CPA/CPL", delta: pop.cpa, fmt: (n: number) => formatMoney(n, pop.currency) },
            ].map((row) => (
              <div
                key={row.label}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 px-2.5 py-2"
              >
                <p className="text-[9px] font-bold uppercase text-[var(--text-muted)]">{row.label}</p>
                <p className="text-sm font-extrabold tabular-nums">{row.fmt(row.delta.current)}</p>
                <DeltaPill pct={row.delta.pctChange} />
              </div>
            ))}
          </div>
        </section>
      )}

      {objectiveRows.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Resultados por objetivo (7d)
          </h3>
          <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
            <table className="min-w-full text-[11px]">
              <thead className="bg-[var(--bg-muted)] text-[var(--text-muted)] uppercase text-[9px]">
                <tr>
                  <th className="text-left px-2 py-1.5">Objetivo</th>
                  <th className="text-right px-2 py-1.5">Gasto</th>
                  <th className="text-right px-2 py-1.5">Resultados</th>
                  <th className="text-right px-2 py-1.5">Δ 7d</th>
                </tr>
              </thead>
              <tbody>
                {objectiveRows.map((r) => {
                  const d = buildPeriodDelta(r.currentResults, r.previousResults);
                  return (
                    <tr key={r.objectiveKey} className="border-t border-[var(--border-subtle)]">
                      <td className="px-2 py-1.5 font-semibold">{r.label}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums">
                        {formatMoney(r.spend, pop?.currency ?? "USD")}
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums">{r.results}</td>
                      <td className="px-2 py-1.5 text-right">
                        <DeltaPill pct={d.pctChange} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {placements.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1">
            <Layers className="w-3 h-3" /> Ubicaciones (últimos 7d)
          </h3>
          <div className="space-y-1.5">
            {placements.map((p) => (
              <div key={p.key} className="flex items-center gap-2 text-[11px]">
                <span className="w-36 shrink-0 font-semibold truncate">{p.label}</span>
                <div className="flex-1 h-2 rounded-full bg-[var(--bg-muted)] overflow-hidden">
                  <div
                    className="h-full bg-[#3B82F6]/80 rounded-full"
                    style={{ width: `${Math.max(4, (p.spend / maxPlacementSpend) * 100)}%` }}
                  />
                </div>
                <span className="w-20 text-right tabular-nums font-mono text-[10px]">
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

function AlertsBlock({ alerts }: { alerts: MetaAlertItem[] }) {
  const top = alerts.slice(0, 8);
  return (
    <section className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3 space-y-1.5">
      <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-1">
        <AlertTriangle className="w-3.5 h-3.5" /> Alertas ({alerts.length})
      </p>
      <ul className="space-y-1 text-[11px] text-amber-950">
        {top.map((a) => (
          <li key={a.id}>
            <span className="font-bold">{a.title}</span>
            {a.detail ? <span className="text-amber-800"> — {a.detail}</span> : null}
          </li>
        ))}
      </ul>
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