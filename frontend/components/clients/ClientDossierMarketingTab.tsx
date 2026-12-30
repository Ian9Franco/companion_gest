"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Check,
  ChevronDown,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Megaphone,
  Plus,
  Sliders,
  BrainCircuit,
  Trash2,
} from "lucide-react";
import { openAiPromptDrawer } from "@/lib/ai/aiDrawerEvents";
import { AdsTrackingEntry, Client } from "@/lib/types";
import { ClientMetaCampaignsPanel } from "./ClientMetaCampaignsPanel";
import { ClientBudgetIntegrationsPanel } from "./ClientBudgetIntegrationsPanel";
import { ClientMetaAdsAgencyInsightsPanel } from "./ClientMetaAdsAgencyInsightsPanel";
import { ClientMetaAdAccountsPanel } from "./ClientMetaAdAccountsPanel";
import { ClientMetaAdsErrorBoundary } from "./ClientMetaAdsErrorBoundary";
import { StructuredPautaDiagnosisCard } from "@/components/clients/ai/StructuredPautaDiagnosisCard";
import { ActivityRibbon } from "@/components/ui/ActivityRibbon";
import { SlidingGroup } from "@/components/ui/SlidingGroup";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { useAppStore } from "@/lib/store";
import { META_SYNCED_EVENT } from "@/lib/meta/metaCache";
import { fetchClientDossier } from "@/lib/clients/refreshClientDossier";
import { useClientMetaOverview } from "@/lib/meta/useClientMetaOverview";
import { useMetaSyncOptional } from "@/components/meta/MetaSyncProvider";
import {
  isTokenExpiredErrorText,
  META_TOKEN_EXPIRED_UI_MESSAGE,
} from "@/lib/meta/metaSyncState";
import { detectClientConversionFocus } from "@/lib/meta/clientConversionFocus";
import { formatDeltaBadge } from "@/lib/meta/metricsCompare";
import { isMetaCampaignCompleted } from "@/lib/meta/campaignDeliveryFilters";

const makeId = (prefix: string) =>
  `${prefix}_${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)}`;

type RibbonMetricKey =
  | "spend"
  | "purchases"
  | "messages"
  | "leads"
  | "results"
  | "clicks"
  | "impressions"
  | "reach";

type RibbonMetricDef = {
  key: RibbonMetricKey;
  label: string;
  short: string;
  unit: string;
  accent: string;
};

const BASE_RIBBON_METRICS: Record<RibbonMetricKey, RibbonMetricDef> = {
  spend: { key: "spend", label: "Gasto diario", short: "Gasto", unit: "", accent: "#3B82F6" },
  purchases: { key: "purchases", label: "Compras diarias", short: "Compras", unit: "compras", accent: "#22C55E" },
  messages: { key: "messages", label: "Mensajes diarios", short: "Mensajes", unit: "msj.", accent: "#8B5CF6" },
  leads: { key: "leads", label: "Formularios / Leads", short: "Leads", unit: "leads", accent: "#F59E0B" },
  results: { key: "results", label: "Resultados totales", short: "Res. total", unit: "res.", accent: "#10B981" },
  clicks: { key: "clicks", label: "Clics diarios", short: "Clics", unit: "clics", accent: "#0EA5E9" },
  impressions: { key: "impressions", label: "Impresiones", short: "Imp.", unit: "imp.", accent: "#6366F1" },
  reach: { key: "reach", label: "Alcance", short: "Alcance", unit: "personas", accent: "#A855F7" },
};

function formatMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: currency || "ARS",
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString("es-AR")}`;
  }
}

function formatNum(n: number) {
  return Math.round(n).toLocaleString("es-AR");
}

function formatShortDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
}

function DeltaBadge({ pct }: { pct: number | null }) {
  if (pct == null) return null;
  const up = pct > 0;
  const down = pct < 0;
  return (
    <span
      className={`rounded-md px-1.5 py-px text-[10px] font-extrabold tabular-nums ${
        up
          ? "meta-insights-delta-up"
          : down
            ? "meta-insights-delta-down"
            : "meta-insights-delta-flat"
      }`}
    >
      {formatDeltaBadge(pct)}
    </span>
  );
}

function pacingStatusMeta(status: "on_track" | "underspending" | "overspending" | "unknown") {
  if (status === "on_track") return { label: "En ritmo", color: "#22C55E" };
  if (status === "overspending") return { label: "Por encima", color: "#EF4444" };
  if (status === "underspending") return { label: "Por debajo", color: "#F59E0B" };
  return { label: "Sin ref.", color: "#9CA3AF" };
}

interface ClientDossierMarketingTabProps {
  client: Client;
  isEditing: boolean;
  authorName?: string;
  isAppAdmin?: boolean;
  onUpdateDossier: (next: Client["dossier"]) => void;
}

/**
 * Solapa "Marketing & Ads" orientada a la acción:
 * 1. Franja resumen única (Gasto, Resultados, CPA, Ritmo mes, Alertas) + controles chicos.
 * 2. Campañas primero (lo que hace actuar hoy).
 * 3. Gráfico diario compacto (ActivityRibbon atado a cambios del dossier).
 * 4. Análisis colapsable (impresiones, alcance, clics, CTR, objetivos, ubicaciones y alertas).
 * 5. Administración / Bitácora al final.
 */
export function ClientDossierMarketingTab({
  client,
  isEditing,
  authorName,
  isAppAdmin,
  onUpdateDossier,
}: ClientDossierMarketingTabProps) {
  const dossier = client.dossier;
  const { selectedFlavorId, updateClientDossier } = useAppStore();
  const [flavorAdminFor, setFlavorAdminFor] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [windowDays, setWindowDays] = useState<7 | 30>(7);
  const [selectedMetric, setSelectedMetric] = useState<RibbonMetricKey>("spend");
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [openModules, setOpenModules] = useState<{
    budget?: boolean;
    log?: boolean;
  }>({});
  const analysisRef = useRef<HTMLElement | null>(null);

  const overview = useClientMetaOverview(client.id, dossier, windowDays);
  const metaSync = useMetaSyncOptional();
  const metaUnconfigured = metaSync?.metaConfigured === false;
  const [linkedMetaLastError, setLinkedMetaLastError] = useState<string | null>(null);
  const metaTokenExpired =
    Boolean(metaSync?.tokenExpired) || isTokenExpiredErrorText(linkedMetaLastError);

  // Bitácora rápida de Ads
  const [adChannel, setAdChannel] = useState<AdsTrackingEntry["channel"]>("Meta Ads");
  const [adSpend, setAdSpend] = useState("");
  const [adNotes, setAdNotes] = useState("");

  const canManageAdLinks =
    Boolean(isAppAdmin) ||
    Boolean(selectedFlavorId && flavorAdminFor === selectedFlavorId);

  const [revealIds, setRevealIds] = useState(false);
  const [linkedMetaAdAccountId, setLinkedMetaAdAccountId] = useState<string | undefined>();

  useEffect(() => {
    if (!client.id || !isSupabaseConfigured()) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let cancelled = false;
    const loadLinkInfo = async () => {
      const { data } = await supabase
        .from("client_ad_account_links")
        .select("external_account_id, last_error")
        .eq("client_id", client.id)
        .eq("source", "meta")
        .eq("active", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!cancelled) {
        if (data?.external_account_id) {
          setLinkedMetaAdAccountId(String(data.external_account_id));
        }
        setLinkedMetaLastError(data?.last_error ? String(data.last_error) : null);
      }
    };
    void loadLinkInfo();
    const onSynced = (ev: Event) => {
      const detail = (ev as CustomEvent<{ clientId?: string }>).detail;
      if (detail?.clientId && detail.clientId !== client.id) return;
      void loadLinkInfo();
    };
    window.addEventListener(META_SYNCED_EVENT, onSynced);
    return () => {
      cancelled = true;
      window.removeEventListener(META_SYNCED_EVENT, onSynced);
    };
  }, [client.id]);

  useEffect(() => {
    if (isAppAdmin) return;
    const flavor = selectedFlavorId;
    if (!flavor || !isSupabaseConfigured()) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let cancelled = false;
    void (async () => {
      try {
        const { data, error } = await supabase.rpc("is_flavor_admin", { p_flavor: flavor });
        if (!cancelled && !error && data) setFlavorAdminFor(flavor);
      } catch {
        /* Sin permisos de admin de flavor: el panel de vínculos queda oculto. */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedFlavorId, isAppAdmin]);

  useEffect(() => {
    if (!client.id || !isSupabaseConfigured()) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const onSynced = (ev: Event) => {
      const detail = (ev as CustomEvent<{ clientId?: string }>).detail;
      if (detail?.clientId && detail.clientId !== client.id) return;
      void fetchClientDossier(supabase, client.id).then((next) => {
        if (next) updateClientDossier(client.id, next);
      });
    };
    window.addEventListener(META_SYNCED_EVENT, onSynced);
    return () => window.removeEventListener(META_SYNCED_EVENT, onSynced);
  }, [client.id, updateClientDossier]);

  const copyVal = (key: string, val: string) => {
    if (!val) return;
    void navigator.clipboard?.writeText(val);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1500);
  };

  const budget = dossier.budget;
  const integrations = dossier.integrations;
  const campaigns = useMemo(() => dossier.activeCampaigns ?? [], [dossier.activeCampaigns]);
  const trackingLinks = dossier.trackingLinks ?? [];
  const adsLog = dossier.adsTracking ?? [];

  const activeCampaignsCount = useMemo(
    () => campaigns.filter((c) => c.status === "activa" && !isMetaCampaignCompleted(c)).length,
    [campaigns],
  );

  const integrationChips = [
    integrations?.businessId && { key: "biz", label: "Business ID", val: integrations.businessId },
    integrations?.adAccountId && { key: "ad", label: "Cuenta Ads", val: integrations.adAccountId },
    integrations?.pixelId && { key: "px", label: "Píxel", val: integrations.pixelId },
    integrations?.catalogId && { key: "cat", label: "Catálogo", val: integrations.catalogId },
    integrations?.tiendanubeStoreId && {
      key: "tn",
      label: "Tiendanube",
      val: integrations.tiendanubeStoreId,
    },
    integrations?.verifiedDomain && {
      key: "dom",
      label: "Dominio",
      val: integrations.verifiedDomain,
    },
  ].filter(Boolean) as { key: string; label: string; val: string }[];

  const hasBudgetOrIntegrations = Boolean(
    budget?.totalAmount ||
      budget?.dailyAmount ||
      dossier.marketingBudget ||
      integrationChips.length > 0 ||
      trackingLinks.length > 0,
  );

  const showBudgetPanel = Boolean(openModules.budget || (isEditing && !hasBudgetOrIntegrations));
  const showLog = Boolean(adsLog.length > 0 || openModules.log || isEditing);

  const conversionFocus = useMemo(
    () =>
      detectClientConversionFocus(client, {
        purchases: overview.totals.purchases,
        leads: overview.totals.leads,
        messages: overview.totals.messages,
        roas: overview.totals.roas,
        purchaseValue: overview.totals.purchaseValue,
      }),
    [
      client,
      overview.totals.purchases,
      overview.totals.leads,
      overview.totals.messages,
      overview.totals.roas,
      overview.totals.purchaseValue,
    ],
  );

  const ribbonMetrics = useMemo<RibbonMetricDef[]>(() => {
    const out: RibbonMetricDef[] = [];
    const availableBreakdown = new Set(overview.resultBreakdown.map((i) => i.key));
    const pushIfNew = (key: RibbonMetricKey) => {
      const def = BASE_RIBBON_METRICS[key];
      if (!out.some((m) => m.key === key)) out.push(def);
    };

    for (const key of conversionFocus.preferredMetrics) {
      if (key === "purchases" || key === "messages" || key === "leads") {
        if (availableBreakdown.has(key)) pushIfNew(key);
        continue;
      }
      if (key === "results" && overview.resultBreakdown.length === 1) continue;
      pushIfNew(key);
    }

    // Asegura que cualquier otro tipo de resultado con volumen > 0 aparezca también.
    for (const item of overview.resultBreakdown) pushIfNew(item.key);
    if (
      overview.resultBreakdown.length !== 1 &&
      (overview.totals.results > 0 || overview.resultBreakdown.length === 0)
    ) {
      pushIfNew("results");
    }
    pushIfNew("clicks");
    pushIfNew("impressions");
    pushIfNew("reach");
    return out;
  }, [conversionFocus.preferredMetrics, overview.resultBreakdown, overview.totals.results]);

  const effectiveMetricKey: RibbonMetricKey = ribbonMetrics.some((m) => m.key === selectedMetric)
    ? selectedMetric
    : "spend";

  const activeMetric =
    ribbonMetrics.find((m) => m.key === effectiveMetricKey) ?? BASE_RIBBON_METRICS.spend;

  const singleResultKpi =
    overview.resultBreakdown.length === 1 ? overview.resultBreakdown[0] : null;

  const ribbonData = useMemo(
    () =>
      overview.windowRows.map((r) => {
        const dayResultParts = [
          r.purchases > 0 ? `${formatNum(r.purchases)} compras` : "",
          r.messages > 0 ? `${formatNum(r.messages)} msj.` : "",
          r.leads > 0 ? `${formatNum(r.leads)} leads` : "",
        ].filter(Boolean);

        const value =
          effectiveMetricKey === "spend"
            ? r.spend
            : effectiveMetricKey === "purchases"
              ? r.purchases
              : effectiveMetricKey === "messages"
                ? r.messages
                : effectiveMetricKey === "leads"
                  ? r.leads
                  : effectiveMetricKey === "results"
                    ? (r.results ?? 0)
                    : effectiveMetricKey === "clicks"
                      ? r.clicks
                      : effectiveMetricKey === "impressions"
                        ? r.impressions
                        : (r.reach ?? 0);

        const subtitle =
          effectiveMetricKey === "spend"
            ? dayResultParts.length > 0
              ? `${dayResultParts.join(" · ")} · ${formatNum(r.clicks)} clics`
              : `${formatNum(r.impressions)} imp · ${formatNum(r.clicks)} clics`
            : effectiveMetricKey === "results" && dayResultParts.length > 0
              ? `${dayResultParts.join(" · ")} · ${formatMoney(r.spend, overview.currency)}`
              : `${formatMoney(r.spend, overview.currency)} invertidos`;

        return {
          label: formatShortDate(r.metric_date),
          value,
          subtitle,
          changeCount: overview.changesByDate[r.metric_date] ?? 0,
        };
      }),
    [overview.windowRows, overview.currency, overview.changesByDate, effectiveMetricKey],
  );

  const handleAddAdLog = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adNotes.trim() && !adSpend.trim()) return;
    const today = new Date().toISOString().slice(0, 10);
    const entry: AdsTrackingEntry = {
      id: makeId("ad"),
      period: today,
      channel: adChannel,
      spend: adSpend.trim() || "—",
      notes: adNotes.trim(),
      updatedBy: authorName,
      updatedAt: today,
    };
    onUpdateDossier({
      ...dossier,
      adsTracking: [entry, ...adsLog],
    });
    setAdSpend("");
    setAdNotes("");
  };

  const openAlertsInAnalysis = () => {
    setAnalysisOpen(true);
    window.setTimeout(() => {
      analysisRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const pacingMeta = overview.pacing ? pacingStatusMeta(overview.pacing.status) : null;

  return (
    <div className="space-y-4">
      {/* 1. Franja resumen única + acciones administrativas chicas */}
      <section className="rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
              Resumen Meta · {overview.windowRows.length || windowDays}d
            </span>
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)] tabular-nums">
              {activeCampaignsCount} activa{activeCampaignsCount === 1 ? "" : "s"} / {campaigns.length}
            </span>
            {metaTokenExpired && (
              <span
                title={`${META_TOKEN_EXPIRED_UI_MESSAGE} Los datos mostrados son caché histórica.`}
                className="inline-flex items-center gap-1 rounded-full border border-rose-500/45 bg-rose-500/15 px-2 py-0.5 text-[10px] font-extrabold text-rose-700 dark:text-rose-200"
              >
                <AlertTriangle className="w-3 h-3 shrink-0" />
                Token de Meta vencido
              </span>
            )}
            {!metaTokenExpired && metaUnconfigured && (
              <span
                title="Falta conectar el token de Meta para este flavor. Los datos mostrados son caché histórica."
                className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 dark:text-amber-200"
              >
                <AlertTriangle className="w-3 h-3 shrink-0" />
                Sin token de Meta
              </span>
            )}
            <span
              title={conversionFocus.reason}
              className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold"
              style={{
                borderColor: `color-mix(in srgb, ${conversionFocus.accent} 45%, transparent)`,
                backgroundColor: `color-mix(in srgb, ${conversionFocus.accent} 14%, transparent)`,
                color: `color-mix(in srgb, ${conversionFocus.accent} 78%, var(--text-primary))`,
              }}
            >
              <span
                className="size-1.5 rounded-full"
                style={{ backgroundColor: conversionFocus.accent }}
                aria-hidden
              />
              {conversionFocus.shortLabel}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <SlidingGroup
              role="group"
              aria-label="Rango de días"
              className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-0.5 text-[10px] font-bold"
            >
              {([7, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  aria-pressed={windowDays === days}
                  onClick={() => setWindowDays(days)}
                  className="ui-option rounded-md px-2.5 py-1 cursor-pointer"
                >
                  {days}d
                </button>
              ))}
            </SlidingGroup>

            <button
              type="button"
              onClick={() =>
                openAiPromptDrawer({
                  scope: "client",
                  clientId: client.id,
                  preset: "pauta_diagnostico",
                  windowPreset: windowDays,
                })
              }
              title="Diagnosticar estas métricas en tu IA"
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--text-primary)] cursor-pointer transition-colors hover:border-[var(--ui-accent-border)]"
            >
              <BrainCircuit
                className="w-3 h-3"
                style={{ color: "var(--ui-accent-ink)" }}
              />
              <span className="hidden sm:inline">Diagnosticar IA</span>
            </button>

            <button
              type="button"
              onClick={() => setOpenModules((m) => ({ ...m, budget: !m.budget }))}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[10.5px] font-bold cursor-pointer transition-colors ${
                showBudgetPanel
                  ? "bg-[var(--ui-accent)] text-[var(--ui-on-accent)] border-transparent"
                  : "ui-accent-soft hover:brightness-95"
              }`}
            >
              <Sliders className="w-3 h-3" />
              <span>{showBudgetPanel ? "Ocultar config." : "Presupuesto / IDs"}</span>
            </button>
          </div>
        </div>

        {metaTokenExpired && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-[11px] font-semibold text-rose-700 dark:text-rose-200 flex items-start gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              {META_TOKEN_EXPIRED_UI_MESSAGE} Los datos mostrados son caché histórica hasta que se
              renueve el token del flavor.
            </span>
          </div>
        )}

        {overview.loading ? (
          <div className="flex items-center gap-2 py-2 text-xs text-[var(--text-muted)]">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Cargando métricas Meta…
          </div>
        ) : overview.hasLinks === false ? (
          <p className="text-xs text-[var(--text-muted)]">
            {overview.loadIssue ??
              "Sin cuenta publicitaria de Meta vinculada todavía."}
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
            {/* Gasto */}
            <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3 py-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Gasto {windowDays}d
                </span>
                <DeltaBadge pct={overview.deltas.spend.pctChange} />
              </div>
              <p className="mt-1 text-base font-extrabold tabular-nums text-[var(--text-primary)] truncate">
                {formatMoney(overview.totals.spend, overview.currency)}
              </p>
            </div>

            {/* Resultados (con desglose explícito por tipo de KPI) */}
            <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3 py-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  {singleResultKpi ? singleResultKpi.shortLabel : "Resultados"}
                </span>
                <DeltaBadge
                  pct={singleResultKpi ? singleResultKpi.pctChange : overview.deltas.results.pctChange}
                />
              </div>
              <p className="mt-1 text-base font-extrabold tabular-nums text-[var(--text-primary)] truncate">
                {formatNum(singleResultKpi ? singleResultKpi.total : overview.totals.results)}
              </p>
              {overview.resultBreakdown.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {overview.resultBreakdown.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => setSelectedMetric(item.key)}
                      title={`Ver ${item.label} en el gráfico diario`}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-px text-[9.5px] font-bold text-[var(--text-primary)] hover:border-[var(--ui-accent-border)] cursor-pointer transition-colors tabular-nums"
                    >
                      <span
                        className="size-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.accent }}
                        aria-hidden
                      />
                      {formatNum(item.total)} {item.unit}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* CPA/CPL o ROAS (si es e-commerce con retorno medido) */}
            {conversionFocus.key === "ecommerce" && overview.totals.roas != null && overview.totals.roas > 0 ? (
              <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3 py-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    ROAS
                  </span>
                  <DeltaBadge pct={overview.deltas.roas.pctChange} />
                </div>
                <p className="mt-1 text-base font-extrabold tabular-nums text-[var(--text-primary)] truncate">
                  {overview.totals.roas.toFixed(2)}x
                </p>
                {overview.totals.purchaseValue > 0 && (
                  <p className="mt-0.5 text-[9.5px] font-mono text-[var(--text-muted)] truncate tabular-nums">
                    Ventas: {formatMoney(overview.totals.purchaseValue, overview.currency)}
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3 py-2.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    {singleResultKpi ? singleResultKpi.costLabel : "Costo / result."}
                  </span>
                  <DeltaBadge pct={overview.deltas.cpa.pctChange} />
                </div>
                <p className="mt-1 text-base font-extrabold tabular-nums text-[var(--text-primary)] truncate">
                  {(singleResultKpi ? singleResultKpi.cpa : overview.totals.cpa) != null
                    ? formatMoney(
                        (singleResultKpi ? singleResultKpi.cpa : overview.totals.cpa) ?? 0,
                        overview.currency,
                      )
                    : "—"}
                </p>
                {overview.resultBreakdown.length > 1 && (
                  <p className="mt-0.5 text-[9.5px] text-[var(--text-muted)] truncate tabular-nums">
                    {overview.resultBreakdown
                      .filter((i) => i.cpa != null)
                      .slice(0, 2)
                      .map((i) => `${formatMoney(i.cpa!, overview.currency)}/${i.unit.replace(".", "")}`)
                      .join(" · ")}
                  </p>
                )}
              </div>
            )}

            {/* Ritmo mes */}
            <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3 py-2.5">
              <div className="flex items-center justify-between gap-1">
                <span className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Ritmo mes
                </span>
                {pacingMeta && (
                  <span
                    className="text-[9.5px] font-extrabold uppercase"
                    style={{ color: pacingMeta.color }}
                  >
                    {pacingMeta.label}
                  </span>
                )}
              </div>
              {overview.pacing ? (
                <>
                  <p className="mt-1 text-base font-extrabold tabular-nums text-[var(--text-primary)] truncate">
                    {overview.pacing.spendPctOfBudget.toFixed(0)}%
                    <span className="ml-1 text-[10px] font-semibold text-[var(--text-muted)]">
                      / {overview.pacing.monthElapsedPct.toFixed(0)}% mes
                    </span>
                  </p>
                  <p className="text-[9.5px] font-mono text-[var(--text-muted)] truncate tabular-nums">
                    {formatMoney(overview.pacing.mtdSpend, overview.pacing.spendCurrency)} de{" "}
                    {formatMoney(overview.pacing.budget.amount, overview.pacing.budget.currency)}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-xs font-bold text-[var(--text-muted)]">
                  Sin presupuesto
                </p>
              )}
            </div>

            {/* Alertas */}
            <button
              type="button"
              onClick={openAlertsInAnalysis}
              className={`rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                overview.hasCriticalAlert
                  ? "border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/15"
                  : overview.alertsCount > 0
                    ? "border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/15"
                    : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]"
              }`}
            >
              <span className="flex items-center gap-1 text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <AlertTriangle
                  className={`w-3 h-3 shrink-0 ${
                    overview.hasCriticalAlert
                      ? "text-rose-500"
                      : overview.alertsCount > 0
                        ? "text-amber-500"
                        : "text-emerald-500"
                  }`}
                />
                Alertas
              </span>
              <p className="mt-1 text-base font-extrabold tabular-nums text-[var(--text-primary)]">
                {overview.alertsCount}
                <span className="ml-1.5 text-[10px] font-semibold text-[var(--text-muted)]">
                  {overview.alertsCount > 0 ? "Ver detalle →" : "Todo ok"}
                </span>
              </p>
            </button>
          </div>
        )}

        {/* Editor de presupuesto / IDs / UTMs (solo cuando se abre) */}
        {showBudgetPanel && (
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-3">
            {integrationChips.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRevealIds((v) => !v)}
                  aria-pressed={revealIds}
                  title={revealIds ? "Ocultar IDs sensibles" : "Mostrar IDs sensibles"}
                  aria-label={revealIds ? "Ocultar IDs" : "Mostrar IDs"}
                  className="inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                >
                  {revealIds ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                </button>
                {integrationChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => copyVal(chip.key, chip.val)}
                    title={`Copiar ${chip.label}`}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] px-3 py-1 text-xs cursor-pointer transition-colors"
                  >
                    <span className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                      {chip.label}:
                    </span>
                    <span className="font-mono font-semibold text-[var(--text-primary)]">
                      {revealIds ? chip.val : "••••••••"}
                    </span>
                    {copiedKey === chip.key ? (
                      <Check className="w-3 h-3 text-emerald-500" />
                    ) : (
                      <Copy className="w-3 h-3 opacity-50" />
                    )}
                  </button>
                ))}
              </div>
            )}

            <ClientBudgetIntegrationsPanel
              budget={dossier.budget}
              legacyMarketingBudget={dossier.marketingBudget}
              integrations={dossier.integrations}
              trackingLinks={trackingLinks}
              onChangeBudget={(nextBudget) => onUpdateDossier({ ...dossier, budget: nextBudget })}
              onChangeIntegrations={(nextInt) =>
                onUpdateDossier({ ...dossier, integrations: nextInt })
              }
              onChangeTrackingLinks={(nextLinks) =>
                onUpdateDossier({ ...dossier, trackingLinks: nextLinks })
              }
            />
          </div>
        )}
      </section>

      <ClientMetaAdsErrorBoundary>
        {/* Etapa 2D: Diagnóstico IA estructurado (JSON) con acciones a tareas */}
        <StructuredPautaDiagnosisCard client={client} />

        {/* 2. Campañas primero (acción principal de hoy) */}
        <section className="rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5">
          <ClientMetaCampaignsPanel
            metaAdAccountId={integrations?.adAccountId ?? linkedMetaAdAccountId}
            metaBusinessId={integrations?.businessId}
            clientId={client.id}
            clientName={client.name}
            campaigns={campaigns}
            audiences={dossier.audiences ?? []}
            metaLastSyncedAt={dossier.metaCampaignsLastSyncedAt}
            canSyncMeta={Boolean(linkedMetaAdAccountId || integrations?.adAccountId)}
            metaTokenExpired={metaTokenExpired}
            onChange={(activeCampaigns) => onUpdateDossier({ ...dossier, activeCampaigns })}
          />
        </section>

        {/* 3. Gráfico diario compacto (ActivityRibbon atado a cambios del dossier) */}
        {overview.hasLinks !== false && ribbonData.length > 0 && (
          <section className="rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4">
            <ActivityRibbon
              embedded
              data={ribbonData}
              label={`${activeMetric.label} (${overview.windowRows.length}d)`}
              unit={effectiveMetricKey === "spend" ? overview.currency : activeMetric.unit}
              color={activeMetric.accent}
              height={110}
              formatValue={
                effectiveMetricKey === "spend"
                  ? (n) => formatMoney(n, overview.currency)
                  : formatNum
              }
              headerRight={
                <SlidingGroup
                  role="group"
                  aria-label="Métrica del gráfico"
                  className="inline-flex flex-wrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-0.5 text-[10px] font-bold"
                >
                  {ribbonMetrics.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      aria-pressed={effectiveMetricKey === m.key}
                      onClick={() => setSelectedMetric(m.key)}
                      className="ui-option rounded-md px-2 py-0.5 cursor-pointer"
                    >
                      {m.short}
                    </button>
                  ))}
                </SlidingGroup>
              }
            />
          </section>
        )}

        {/* 4. Análisis colapsable (métricas secundarias, comparativa, objetivos, ubicaciones y alertas) */}
        {overview.hasLinks !== false && (
          <section
            ref={analysisRef}
            className={`rounded-[22px] bg-[var(--bg-surface)] border overflow-hidden transition-colors ${
              analysisOpen ? "border-[var(--ui-accent-border)]" : "border-[var(--border-subtle)]"
            }`}
          >
            <button
              type="button"
              aria-expanded={analysisOpen}
              onClick={() => setAnalysisOpen((v) => !v)}
              className={`flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left cursor-pointer transition-colors ${
                analysisOpen ? "ui-accent-soft" : "hover:bg-[var(--bg-canvas)]/50"
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <BarChart3 className="w-4 h-4 text-[var(--ui-accent-ink)] shrink-0" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)]">
                  Análisis: impresiones, alcance, comparativa, objetivos y ubicaciones
                </span>
              </div>
              <span
                className={`grid size-6 shrink-0 place-items-center rounded-full border transition-colors ${
                  analysisOpen
                    ? "bg-[var(--ui-accent)] text-[var(--ui-on-accent)] border-transparent"
                    : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                }`}
              >
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${analysisOpen ? "rotate-180" : ""}`}
                />
              </span>
            </button>

            {analysisOpen && (
              <div className="px-4 pb-4 space-y-3 border-t border-[var(--border-subtle)] pt-3">
                {/* Métricas secundarias que antes saturaban la franja superior */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {[
                    { label: "Impresiones", value: formatNum(overview.totals.impressions), pct: overview.deltas.impressions.pctChange },
                    { label: "Alcance", value: formatNum(overview.totals.reach), pct: null },
                    { label: "Clics", value: formatNum(overview.totals.clicks), pct: overview.deltas.clicks.pctChange },
                    { label: "CTR", value: `${overview.totals.ctr.toFixed(2)}%`, pct: overview.deltas.ctr.pctChange },
                    { label: "CPC", value: formatMoney(overview.totals.cpc, overview.currency), pct: null },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                          {item.label}
                        </span>
                        <DeltaBadge pct={item.pct} />
                      </div>
                      <p className="mt-0.5 text-sm font-extrabold tabular-nums text-[var(--text-primary)]">
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>

                <ClientMetaAdsAgencyInsightsPanel clientId={client.id} dossier={dossier} />
              </div>
            )}
          </section>
        )}

        {canManageAdLinks && <ClientMetaAdAccountsPanel clientId={client.id} compact />}
      </ClientMetaAdsErrorBoundary>

      {/* Barra de módulos opcionales */}
      {!showLog && (
        <div className="flex flex-wrap items-center gap-2 px-1">
          <span className="text-[11px] font-bold text-[var(--text-muted)]">
            Sumar bloque:
          </span>
          <button
            type="button"
            onClick={() => setOpenModules((m) => ({ ...m, log: true }))}
            className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)] border border-dashed border-[var(--border-strong)] hover:border-[var(--accent-primary)] px-3 py-1.5 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            <Megaphone className="w-3.5 h-3.5" /> + Bitácora de Ads
          </button>
        </div>
      )}

      {/* Bitácora fechada de Ads */}
      {showLog && (
        <section className="rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-3">
          <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1.5">
            <Megaphone className="w-3.5 h-3.5" /> Bitácora de seguimiento Ads ({adsLog.length})
          </h3>

          {isEditing && (
            <form onSubmit={handleAddAdLog} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <select
                value={adChannel}
                onChange={(e) => setAdChannel(e.target.value as AdsTrackingEntry["channel"])}
                className="sm:col-span-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs font-bold text-[var(--text-primary)]"
              >
                <option value="Meta Ads">Meta Ads</option>
                <option value="Google Ads">Google Ads</option>
                <option value="TikTok Ads">TikTok Ads</option>
                <option value="YouTube">YouTube</option>
                <option value="Mailing">Mailing</option>
              </select>
              <input
                type="text"
                value={adSpend}
                onChange={(e) => setAdSpend(e.target.value)}
                placeholder="Gasto / Cambio (ej. $4.500/día)"
                className="sm:col-span-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
              <input
                type="text"
                value={adNotes}
                onChange={(e) => setAdNotes(e.target.value)}
                placeholder="Nota fechada de optimización, rechazos o novedades..."
                className="sm:col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
              />
              <button
                type="submit"
                className="sm:col-span-1 rounded-xl bg-[var(--accent-primary)] text-white py-2 text-xs font-bold inline-flex items-center justify-center cursor-pointer"
                title="Registrar entrada"
              >
                <Plus className="w-4 h-4" />
              </button>
            </form>
          )}

          {adsLog.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              Sin entradas en la bitácora todavía.
            </p>
          ) : (
            <div className="space-y-2">
              {adsLog.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3.5 py-2.5 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-mono font-bold text-[var(--text-primary)]">
                        {item.period}
                      </span>
                      <span className="rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                        {item.channel}
                      </span>
                      {item.spend && item.spend !== "—" && (
                        <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                          {item.spend}
                        </span>
                      )}
                    </div>
                    {item.notes && (
                      <p className="text-xs text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
                        {item.notes}
                      </p>
                    )}
                  </div>
                  {isEditing && (
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateDossier({
                          ...dossier,
                          adsTracking: adsLog.filter((a) => a.id !== item.id),
                        })
                      }
                      className="p-1 text-rose-500 hover:bg-rose-500/10 rounded-lg cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
