"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronRight,
  Copy,
  Check,
  ExternalLink,
  Layers,
  Loader2,
  MessageSquareText,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  Trash2,
  AlertCircle,
  ArrowDownWideNarrow,
} from "lucide-react";
import { useMetaSync } from "@/components/meta/MetaSyncProvider";
import { META_TOKEN_EXPIRED_UI_MESSAGE } from "@/lib/meta/metaSyncState";
import { META_SYNCED_EVENT } from "@/lib/meta/metaCache";
import {
  AD_FORMATS,
  ClientAd,
  ClientAdFormat,
  ClientAdResults,
  ClientAdSet,
  ClientAudience,
  ClientCampaign,
} from "@/lib/types";
import { ShareMetaToChatButton } from "@/components/clients/ShareMetaToChatButton";
import { openInstagramPhonePreview } from "@/components/clients/InstagramPhonePreview";
import { MetaAdsManagerLinkButton } from "@/components/meta/MetaAdsManagerLinkButton";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import { SlidingGroup } from "@/components/ui/SlidingGroup";
import { buildMetaAdAccountCampaignsUrl } from "@/lib/meta/adsManagerUrl";
import { isNewMetaEntity } from "@/lib/meta/isNewMetaEntity";
import { metaSevenDayMetricParts } from "@/lib/meta/metaSevenDayMetrics";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  campaignHasDeliveryOrActionIssue,
  filterMetaCampaignsForView,
  getCampaignDeliveryState,
  type CampaignStatusFilter,
} from "@/lib/meta/campaignDeliveryFilters";
import { sortClientAdsByCreatedTime } from "@/lib/meta/sortClientAds";

function campaignObjectiveBadgeClass(objective: string): string {
  const o = objective.toLowerCase();
  if (o.includes("venta") || o.includes("sales") || o.includes("convers")) {
    return "meta-objective-badge meta-objective-badge--sales";
  }
  if (o.includes("traf") || o.includes("tráf") || o.includes("traffic")) {
    return "meta-objective-badge meta-objective-badge--traffic";
  }
  if (o.includes("interacc") || o.includes("engag") || o.includes("mensaj") || o.includes("messag")) {
    return "meta-objective-badge meta-objective-badge--engagement";
  }
  if (o.includes("lead") || o.includes("potencial") || o.includes("form")) {
    return "meta-objective-badge meta-objective-badge--leads";
  }
  return "meta-objective-badge meta-objective-badge--default";
}

function makeId(prefix: string) {
  return `${prefix}_${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)}`;
}

const OBJECTIVES = [
  "Ventas / Conversiones",
  "Mensajes (WhatsApp / IG)",
  "Tráfico",
  "Clientes potenciales (Leads)",
  "Reconocimiento",
  "Interacción",
];

interface ClientMetaCampaignsPanelProps {
  clientId?: string;
  clientName?: string;
  campaigns: ClientCampaign[];
  audiences: ClientAudience[];
  onChange: (next: ClientCampaign[]) => void;
  /** ISO timestamp del último sync automático Meta → dossier */
  metaLastSyncedAt?: string;
  metaAdAccountId?: string;
  metaBusinessId?: string;
  canSyncMeta?: boolean;
  metaTokenExpired?: boolean;
}

/**
 * Gestor jerárquico de Campañas → Conjuntos de Anuncios (`adSets`) → Anuncios (`ads`)
 * con ID externo, objetivo, presupuesto diario/mensual, fechas, vinculación a Públicos,
 * creativos (formato, copy, título, CTA, URL, UTM) y métricas de resultados.
 */
function formatSyncedLabel(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString("es-AR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function MetaAdResultsChips({
  results,
  objective,
}: {
  results: ClientAdResults;
  objective?: string;
}) {
  const key = (objective ?? "").toUpperCase();
  const showMessages =
    key.includes("MESSAGE") || Boolean(results.messages);
  const showLeads = key.includes("LEAD") || Boolean(results.leads);
  const showPurchases =
    key.includes("SALE") ||
    key.includes("CONVERSION") ||
    Boolean(results.purchases);

  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[var(--border-subtle)] text-[10px] font-mono font-bold tabular-nums">
      <span className="rounded bg-[var(--bg-muted)] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[var(--text-secondary)]">
        {results.period}
      </span>
      {results.spend && (
        <span className="keep-light rounded bg-[#DBEAFE] text-[#1E3A8A] px-1.5 py-0.5">
          Gasto: {results.spend}
        </span>
      )}
      {results.impressions && (
        <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[var(--text-primary)]">
          Imp: {results.impressions}
        </span>
      )}
      {results.clicks && (
        <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[var(--text-primary)]">
          Clics: {results.clicks}
        </span>
      )}
      {results.ctr && (
        <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[var(--text-primary)]">
          CTR: {results.ctr}
        </span>
      )}
      {showMessages && results.messages && (
        <span className="rounded ui-accent-soft px-1.5 py-0.5">Mensajes: {results.messages}</span>
      )}
      {showMessages && results.costPerMessage && (
        <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[var(--text-primary)]">
          Costo/msg: {results.costPerMessage}
        </span>
      )}
      {showLeads && results.leads && (
        <span className="keep-light rounded bg-[#E0E7FF] text-[#312E81] px-1.5 py-0.5">
          Leads: {results.leads}
        </span>
      )}
      {showLeads && results.costPerLead && (
        <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[var(--text-primary)]">
          CPL: {results.costPerLead}
        </span>
      )}
      {results.resultsCount &&
        results.resultsLabel &&
        (results.resultsLabel !== "Compras" || results.purchases) && (
        <span className="keep-light rounded bg-[#DCFCE7] text-[#14532D] px-1.5 py-0.5">
          {results.resultsLabel}: {results.resultsCount}
        </span>
      )}
      {showPurchases && results.purchases && (
        <span className="keep-light rounded bg-[#DCFCE7] text-[#14532D] px-1.5 py-0.5">
          Compras: {results.purchases}
        </span>
      )}
      {results.costPerPurchase && (
        <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[var(--text-primary)]">
          CPA: {results.costPerPurchase}
        </span>
      )}
      {results.roas && (showPurchases || results.purchases) && (
        <span className="keep-light rounded bg-[#FEF3C7] text-[#92400E] px-1.5 py-0.5">
          ROAS: {results.roas}
        </span>
      )}
    </div>
  );
}

function formatCreatedDate(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("es-AR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

const META_NEW_ENTITY_SURFACE =
  "bg-emerald-500/[0.07] border-emerald-500/30";

function AdCreativeThumbnail({
  ad,
  clientName,
}: {
  ad: ClientAd;
  clientName?: string;
}) {
  const [failed, setFailed] = useState(false);
  const proxySrc =
    ad.metaCreativeId && !failed
      ? `/api/meta/creative-thumbnail?id=${encodeURIComponent(ad.metaCreativeId)}`
      : null;
  const src = proxySrc || ad.creativeImageUrl || ad.creativeThumbnailUrl;
  if (!src) return null;
  const isVideoAd = ad.format === "Video";

  const handleOpenPreview = () => {
    openInstagramPhonePreview({
      items: [
        {
          id: ad.externalId || ad.id,
          kind: "post",
          media_type: isVideoAd ? "VIDEO" : "IMAGE",
          thumbnail_url: ad.creativeImageUrl || src,
          // No pasar URL JPG en media_url para anuncios de video (evita <video> trabado en 0:00).
          media_url: isVideoAd ? undefined : ad.creativeImageUrl || src,
          metaAdId: ad.externalId,
          metaCreativeId: ad.metaCreativeId,
          metaAdFormat: ad.format,
          permalink: ad.url || undefined,
          caption: [ad.headline, ad.primaryText].filter(Boolean).join("\n\n") || ad.name,
          timestamp: ad.createdTime,
        },
      ],
      activeIndex: 0,
      username: clientName || ad.name || "Meta Ads",
      profileUrl: ad.url || "",
    });
  };

  return (
    <button
      type="button"
      onClick={handleOpenPreview}
      title="Abrir vista previa del anuncio"
      className="w-14 h-14 rounded-lg overflow-hidden border border-[var(--border-subtle)] shrink-0 bg-[var(--bg-muted)] cursor-pointer transition hover:scale-[1.03] hover:ring-2 hover:ring-[var(--accent-primary)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={ad.name || "Miniatura del anuncio"}
        className="w-full h-full object-cover"
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => {
          if (proxySrc && (ad.creativeThumbnailUrl || ad.creativeImageUrl)) {
            setFailed(true);
            return;
          }
          setFailed(true);
        }}
      />
    </button>
  );
}

function MetaNuevoBadge() {
  return (
    <span
      title="Creado en los últimos 7 días"
      className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300"
    >
      Nuevo
    </span>
  );
}

const TEMPLATE_SOURCE_LABEL: Record<"whatsapp" | "instagram" | "messenger", string> = {
  whatsapp: "WhatsApp",
  instagram: "IG",
  messenger: "Messenger",
};

type RemoteTemplateFlow = {
  id?: string;
  name?: string;
  welcome_message_sequence?: {
    text?: string;
    message_text?: string;
    ice_breakers?: Array<{ question?: string; title?: string } | string>;
  } | string;
};

const templateFlowsCache = new Map<string, RemoteTemplateFlow[]>();

function extractFlowDetails(flow: RemoteTemplateFlow): {
  name?: string;
  text?: string;
  iceBreakers: string[];
} {
  const seq = flow.welcome_message_sequence;
  let text: string | undefined;
  const iceBreakers: string[] = [];

  if (typeof seq === "string") {
    text = seq;
  } else if (seq && typeof seq === "object") {
    text = seq.text ?? seq.message_text;
    if (Array.isArray(seq.ice_breakers)) {
      for (const item of seq.ice_breakers) {
        if (typeof item === "string" && item.trim()) iceBreakers.push(item.trim());
        else if (item && typeof item === "object") {
          const q = item.question ?? item.title;
          if (q && q.trim()) iceBreakers.push(q.trim());
        }
      }
    }
  }

  return { name: flow.name, text, iceBreakers };
}

function AdMessageTemplateBadge({
  template,
  clientId,
}: {
  template: NonNullable<ClientAd["messageTemplate"]>;
  clientId?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remote, setRemote] = useState<{
    name?: string;
    text?: string;
    iceBreakers: string[];
  } | null>(null);

  const displayName = remote?.name ?? template.name;
  const displayText = remote?.text ?? template.text;
  const displayIceBreakers =
    remote?.iceBreakers?.length ? remote.iceBreakers : template.iceBreakers ?? [];

  const title =
    displayName ||
    (template.id ? `ID ${template.id}` : displayText ? displayText.slice(0, 48) : "Plantilla");
  const hasInlineDetails = Boolean(displayText || displayIceBreakers.length > 0);
  const canFetchRemote = Boolean(template.id && clientId && !hasInlineDetails);
  const clickable = hasInlineDetails || canFetchRemote;
  const channel = template.source ? TEMPLATE_SOURCE_LABEL[template.source] : null;

  const handleToggle = async () => {
    if (!clickable) return;
    const nextExpanded = !expanded;
    setExpanded(nextExpanded);

    if (!nextExpanded || !canFetchRemote || remote || loading || !clientId || !template.id) {
      return;
    }

    const cached = templateFlowsCache.get(clientId);
    if (cached) {
      const match = cached.find((f) => String(f.id ?? "") === String(template.id));
      if (match) {
        setRemote(extractFlowDetails(match));
        return;
      }
      setError("No se encontró esta plantilla en la Página vinculada.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/clients/${encodeURIComponent(clientId)}/meta-message-templates`);
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        flows?: RemoteTemplateFlow[];
      };
      if (!res.ok || !data.ok) {
        setError(data.error ?? "No se pudo obtener el contenido de la plantilla desde Meta.");
        return;
      }
      const flows = Array.isArray(data.flows) ? data.flows : [];
      templateFlowsCache.set(clientId, flows);
      const match = flows.find((f) => String(f.id ?? "") === String(template.id));
      if (!match) {
        setError("Meta no devolvió contenido para este ID en la Página vinculada.");
        return;
      }
      setRemote(extractFlowDetails(match));
    } catch {
      setError("Error de red al consultar la plantilla.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-2 py-1 text-[10px]">
      <button
        type="button"
        onClick={() => void handleToggle()}
        className={`flex w-full items-center gap-1.5 text-left ${clickable ? "cursor-pointer" : "cursor-default"}`}
        title={
          displayName
            ? `Plantilla de mensaje: ${displayName}`
            : canFetchRemote
              ? "Click para traer el contenido de esta plantilla desde Meta"
              : "Plantilla de mensaje detectada en Meta"
        }
      >
        <MessageSquareText className="size-3 shrink-0 text-[var(--text-muted)]" />
        <span className="shrink-0 font-bold text-[var(--text-secondary)]">Plantilla:</span>
        <span className="min-w-0 flex-1 truncate font-semibold text-[var(--text-primary)]">
          {title}
        </span>
        {canFetchRemote && !expanded && (
          <span className="shrink-0 text-[9px] font-bold text-[var(--accent-secondary)]">
            Ver
          </span>
        )}
        {channel && (
          <span className="shrink-0 rounded-full border border-[var(--border-subtle)] px-1.5 py-px text-[9px] font-bold text-[var(--text-muted)]">
            {channel}
          </span>
        )}
        {clickable && (
          <ChevronRight
            className={`size-3 shrink-0 text-[var(--text-muted)] transition-transform ${expanded ? "rotate-90" : ""}`}
          />
        )}
      </button>
      {expanded && (
        <div className="mt-1.5 space-y-1 border-t border-[var(--border-subtle)] pt-1.5 text-[10.5px] text-[var(--text-secondary)]">
          {template.id && displayName && (
            <p className="font-mono text-[9.5px] text-[var(--text-muted)]">ID: {template.id}</p>
          )}
          {loading && (
            <p className="inline-flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
              <Loader2 className="size-3 animate-spin" /> Consultando plantilla en Meta…
            </p>
          )}
          {error && <p className="text-[10px] text-amber-600 dark:text-amber-400">{error}</p>}
          {displayText && <p className="whitespace-pre-wrap">{displayText}</p>}
          {displayIceBreakers.length > 0 && (
            <ul className="space-y-0.5 pt-0.5">
              {displayIceBreakers.map((q, idx) => (
                <li
                  key={`${q}-${idx}`}
                  className="rounded-md bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] text-[var(--text-primary)]"
                >
                  • {q}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export function ClientMetaCampaignsPanel({
  clientId,
  clientName,
  campaigns,
  audiences,
  onChange,
  metaLastSyncedAt,
  metaAdAccountId,
  metaBusinessId,
  canSyncMeta = false,
  metaTokenExpired = false,
}: ClientMetaCampaignsPanelProps) {
  const {
    syncClient,
    progress: metaProgress,
    metaConfigured,
    tokenExpired: providerTokenExpired,
    teamSyncBlocked,
    teamSyncBlockedMessage,
    manualSyncEnabled,
    disabledByEnv,
  } = useMetaSync();
  const isTokenExpired = Boolean(providerTokenExpired || metaTokenExpired);
  const manualSyncPaused = manualSyncEnabled === false || disabledByEnv;
  const [syncError, setSyncError] = useState<string | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [expandedTemplateAdIds, setExpandedTemplateAdIds] = useState<Record<string, boolean>>({});
  const clientSyncing =
    canSyncMeta &&
    clientId &&
    metaProgress.status === "running" &&
    metaProgress.total <= 1;

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const t = window.setTimeout(() => setCooldownSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldownSec]);

  const handleActualizarMeta = async () => {
    if (!clientId || cooldownSec > 0 || clientSyncing || teamSyncBlocked || manualSyncPaused) {
      return;
    }
    setSyncError(null);
    try {
      await syncClient(clientId, clientName ?? "Cliente", 7);
      setCooldownSec(90);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Error de sync";
      setSyncError(msg);
      const match = msg.match(/(\d+)s/);
      if (match) setCooldownSec(Number(match[1]));
    }
  };

  useEffect(() => {
    if (!clientId) return;
    const onSynced = (ev: Event) => {
      const detail = (ev as CustomEvent<{ clientId?: string }>).detail;
      if (!detail?.clientId || detail.clientId === clientId) {
        setSyncError(null);
      }
    };
    window.addEventListener(META_SYNCED_EVENT, onSynced);
    return () => window.removeEventListener(META_SYNCED_EVENT, onSynced);
  }, [clientId]);

  const [expandedCampaigns, setExpandedCampaigns] = useState<Record<string, boolean>>({});
  const [expandedAdSets, setExpandedAdSets] = useState<Record<string, boolean>>({});
  const [editingCampaignId, setEditingCampaignId] = useState<string | null>(null);
  const [addingAdSetFor, setAddingAdSetFor] = useState<string | null>(null);
  const [editingAdSetId, setEditingAdSetId] = useState<string | null>(null);
  const [addingAdFor, setAddingAdFor] = useState<{ campaignId: string; adSetId: string } | null>(null);
  const [editingAdId, setEditingAdId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [adCreatorsByExternalId, setAdCreatorsByExternalId] = useState<Record<string, string>>(
    {},
  );
  const [statusFilter, setStatusFilter] = useState<CampaignStatusFilter>("active");
  const [onlyDelivering, setOnlyDelivering] = useState(true);
  const [onlyMetaIssues, setOnlyMetaIssues] = useState(false);
  const [highlightedChange, setHighlightedChange] = useState<{
    entityName: string;
    entityLevel: string;
    changeKind: string;
    targetAdId?: string;
    targetAdSetId?: string;
    targetCampaignId?: string;
  } | null>(null);

  useEffect(() => {
    const onHighlight = (e: Event) => {
      const detail = (
        e as CustomEvent<{
          entityName?: string;
          entityLevel?: string;
          changeKind?: string;
        }>
      ).detail;
      if (!detail?.entityName) return;
      const needle = detail.entityName.trim().toLowerCase();
      const kind = String(detail.changeKind ?? "").toLowerCase();

      let targetCampaignId: string | undefined;
      let targetAdSetId: string | undefined;
      let targetAdId: string | undefined;

      for (const camp of campaigns) {
        if (camp.name.trim().toLowerCase() === needle) {
          targetCampaignId = camp.id;
          break;
        }
        for (const adSet of camp.adSets ?? []) {
          if (adSet.name.trim().toLowerCase() === needle) {
            targetCampaignId = camp.id;
            targetAdSetId = adSet.id;
            break;
          }
          for (const ad of adSet.ads ?? []) {
            if (ad.name.trim().toLowerCase() === needle) {
              targetCampaignId = camp.id;
              targetAdSetId = adSet.id;
              targetAdId = ad.id;
              break;
            }
          }
          if (targetAdId) break;
        }
        if (targetCampaignId) break;
      }

      // Si el cambio es desactivado/eliminado/pausado o no es visible, habilitamos mostrar no activas.
      if (
        kind.includes("deactiv") ||
        kind.includes("remov") ||
        kind.includes("delet") ||
        kind.includes("paus") ||
        kind.includes("archiv") ||
        !targetCampaignId
      ) {
        setStatusFilter("all");
        setOnlyDelivering(false);
        setOnlyMetaIssues(false);
      }

      if (targetCampaignId) {
        setExpandedCampaigns((prev) => ({ ...prev, [targetCampaignId!]: true }));
      }
      if (targetAdSetId) {
        setExpandedAdSets((prev) => ({ ...prev, [targetAdSetId!]: true }));
      }

      setHighlightedChange({
        entityName: String(detail.entityName),
        entityLevel: String(detail.entityLevel ?? "anuncio"),
        changeKind: String(detail.changeKind ?? "modificado"),
        targetAdId,
        targetAdSetId,
        targetCampaignId,
      });

      const scrollTargetId = targetAdId
        ? `meta-ad-${targetAdId}`
        : targetAdSetId
          ? `meta-adset-${targetAdSetId}`
          : targetCampaignId
            ? `meta-camp-${targetCampaignId}`
            : "meta-campaigns-panel";

      window.setTimeout(() => {
        document
          .getElementById(scrollTargetId)
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 320);
    };
    window.addEventListener("companion:meta-highlight-entity", onHighlight);
    return () => window.removeEventListener("companion:meta-highlight-entity", onHighlight);
  }, [campaigns]);

  // Si llegamos desde una notificación de Meta Ads (?metaEntityName=...), disparamos el foco una sola vez
  useEffect(() => {
    if (typeof window === "undefined" || campaigns.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const metaEntityName = params.get("metaEntityName");
    if (!metaEntityName) return;
    const metaChangeId = params.get("metaChangeId") ?? undefined;
    const metaEntityLevel = params.get("metaEntityLevel") ?? "anuncio";
    const metaChangeKind = params.get("metaChangeKind") ?? "modificado";
    const timer = window.setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent("companion:meta-highlight-entity", {
          detail: {
            changeId: metaChangeId,
            entityName: metaEntityName,
            entityLevel: metaEntityLevel,
            changeKind: metaChangeKind,
          },
        }),
      );
    }, 180);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaigns.length > 0]);
  const [adsNewestFirst, setAdsNewestFirst] = useState(true);

  const hasSyncedMetaCampaigns = useMemo(
    () => campaigns.some((c) => c.channel === "Meta Ads" && (c.metaSynced || c.externalId)),
    [campaigns],
  );

  const visibleCampaigns = useMemo(
    () =>
      filterMetaCampaignsForView(campaigns, {
        statusFilter,
        onlyDelivering,
        onlyIssues: onlyMetaIssues,
      }),
    [campaigns, statusFilter, onlyDelivering, onlyMetaIssues],
  );

  const filterCounts = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let delivering = 0;
    let issues = 0;
    for (const c of campaigns) {
      if (c.status === "activa") active++;
      else inactive++;
      if (getCampaignDeliveryState(c).delivering) delivering++;
      if (c.channel === "Meta Ads" && c.metaSynced && campaignHasDeliveryOrActionIssue(c)) {
        issues++;
      }
    }
    return { active, inactive, delivering, issues };
  }, [campaigns]);

  useEffect(() => {
    if (!clientId || !isSupabaseConfigured()) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let cancelled = false;
    void (async () => {
      try {
        const { data, error } = await supabase
          .from("client_ad_structure_changes")
          .select("external_id, actor_name, occurred_at")
          .eq("client_id", clientId)
          .eq("change_kind", "added")
          .eq("entity_level", "ad")
          .not("actor_name", "is", null)
          .order("occurred_at", { ascending: false });
        if (cancelled || error) return;
        const map: Record<string, string> = {};
        for (const row of data ?? []) {
          const id = String(row.external_id ?? "");
          const name = String(row.actor_name ?? "").trim();
          if (!id || !name || map[id]) continue;
          map[id] = name;
        }
        setAdCreatorsByExternalId(map);
      } catch {
        /* best-effort */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  // Nuevo formulario de campaña
  const [cName, setCName] = useState("");
  const [cChannel, setCChannel] = useState<ClientCampaign["channel"]>("Google Ads");
  const [cExternalId, setCExternalId] = useState("");
  const [cObjective, setCObjective] = useState(OBJECTIVES[0]);
  const [cDaily, setCDaily] = useState("");
  const [cMonthly, setCMonthly] = useState("");
  const [cStart, setCStart] = useState("");
  const [cEnd, setCEnd] = useState("");

  // Nuevo conjunto de anuncios
  const [asName, setAsName] = useState("");
  const [asAudienceId, setAsAudienceId] = useState("");
  const [asAudienceLabel, setAsAudienceLabel] = useState("");
  const [asDaily, setAsDaily] = useState("");

  // Nuevo anuncio
  const [adName, setAdName] = useState("");
  const [adFormat, setAdFormat] = useState<ClientAdFormat>("Imagen");
  const [adPrimaryText, setAdPrimaryText] = useState("");
  const [adHeadline, setAdHeadline] = useState("");
  const [adCta, setAdCta] = useState("Comprar");
  const [adUrl, setAdUrl] = useState("");
  const [adUtm, setAdUtm] = useState("");
  const [adStatus, setAdStatus] = useState<ClientAd["status"]>("activo");
  const [rPeriod, setRPeriod] = useState("");
  const [rSpend, setRSpend] = useState("");
  const [rImpressions, setRImpressions] = useState("");
  const [rClicks, setRClicks] = useState("");
  const [rCtr, setRCtr] = useState("");
  const [rPurchases, setRPurchases] = useState("");
  const [rCpp, setRCpp] = useState("");
  const [rRoas, setRRoas] = useState("");
  const [rMessages, setRMessages] = useState("");

  const copyText = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
  };

  const resetCampaignForm = () => {
    setEditingCampaignId(null);
    setCName("");
    setCChannel("Meta Ads");
    setCExternalId("");
    setCObjective(OBJECTIVES[0]);
    setCDaily("");
    setCMonthly("");
    setCStart("");
    setCEnd("");
  };

  const startEditCampaign = (camp: ClientCampaign) => {
    setEditingCampaignId(camp.id);
    setCName(camp.name);
    setCChannel(camp.channel);
    setCExternalId(camp.externalId ?? "");
    setCObjective(camp.objective || OBJECTIVES[0]);
    setCDaily(camp.dailyBudget ?? "");
    setCMonthly(camp.monthlyBudget ?? "");
    setCStart(camp.startDate ?? "");
    setCEnd(camp.endDate ?? "");
  };

  const handleAddCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;
    const payload = {
      name: cName.trim(),
      channel: cChannel,
      monthlyBudget: cMonthly.trim(),
      dailyBudget: cDaily.trim() || undefined,
      externalId: cExternalId.trim() || undefined,
      objective: cObjective,
      startDate: cStart || undefined,
      endDate: cEnd || undefined,
    };
    if (editingCampaignId) {
      updateCampaign(editingCampaignId, (c) => ({ ...c, ...payload }));
    } else {
      const created: ClientCampaign = {
        id: makeId("cmp"),
        ...payload,
        status: "activa",
        adSets: [],
      };
      onChange([created, ...campaigns]);
      setExpandedCampaigns((prev) => ({ ...prev, [created.id]: true }));
    }
    resetCampaignForm();
  };

  const updateCampaign = (id: string, fn: (c: ClientCampaign) => ClientCampaign) => {
    onChange(campaigns.map((c) => (c.id === id ? fn(c) : c)));
  };

  const resetAdSetForm = () => {
    setAddingAdSetFor(null);
    setEditingAdSetId(null);
    setAsName("");
    setAsAudienceId("");
    setAsAudienceLabel("");
    setAsDaily("");
  };

  const startEditAdSet = (campaignId: string, adSet: ClientAdSet) => {
    setExpandedCampaigns((prev) => ({ ...prev, [campaignId]: true }));
    setAddingAdSetFor(campaignId);
    setEditingAdSetId(adSet.id);
    setAsName(adSet.name);
    setAsAudienceId(adSet.audienceId ?? "");
    setAsAudienceLabel(adSet.audienceLabel ?? "");
    setAsDaily(adSet.dailyBudget ?? "");
  };

  const handleAddAdSet = (campaignId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (!asName.trim()) return;
    const linkedAudience = audiences.find((a) => a.id === asAudienceId);
    const payload = {
      name: asName.trim(),
      audienceId: linkedAudience?.id,
      audienceLabel: linkedAudience?.name || asAudienceLabel.trim() || undefined,
      dailyBudget: asDaily.trim() || undefined,
    };
    if (editingAdSetId) {
      updateCampaign(campaignId, (c) => ({
        ...c,
        adSets: (c.adSets ?? []).map((as) =>
          as.id === editingAdSetId ? { ...as, ...payload } : as
        ),
      }));
    } else {
      const created: ClientAdSet = {
        id: makeId("adset"),
        ...payload,
        status: "activo",
        ads: [],
      };
      updateCampaign(campaignId, (c) => ({
        ...c,
        adSets: [...(c.adSets ?? []), created],
      }));
    }
    resetAdSetForm();
  };

  const resetAdForm = () => {
    setAddingAdFor(null);
    setEditingAdId(null);
    setAdName("");
    setAdFormat("Imagen");
    setAdPrimaryText("");
    setAdHeadline("");
    setAdCta("Comprar");
    setAdUrl("");
    setAdUtm("");
    setAdStatus("activo");
    setRPeriod("");
    setRSpend("");
    setRImpressions("");
    setRClicks("");
    setRCtr("");
    setRPurchases("");
    setRCpp("");
    setRRoas("");
    setRMessages("");
  };

  const startEditAd = (campaignId: string, adSetId: string, ad: ClientAd) => {
    setAddingAdFor({ campaignId, adSetId });
    setEditingAdId(ad.id);
    setAdName(ad.name);
    setAdFormat(ad.format);
    setAdPrimaryText(ad.primaryText);
    setAdHeadline(ad.headline);
    setAdCta(ad.cta);
    setAdUrl(ad.url);
    setAdUtm(ad.utmParams);
    setAdStatus(ad.status);
    setRPeriod(ad.results?.period ?? "");
    setRSpend(ad.results?.spend ?? "");
    setRImpressions(ad.results?.impressions ?? "");
    setRClicks(ad.results?.clicks ?? "");
    setRCtr(ad.results?.ctr ?? "");
    setRPurchases(ad.results?.purchases ?? "");
    setRCpp(ad.results?.costPerPurchase ?? "");
    setRRoas(ad.results?.roas ?? "");
    setRMessages(ad.results?.messages ?? "");
  };

  const handleAddAd = (campaignId: string, adSetId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (!adName.trim()) return;
    const hasResults = Boolean(
      rPeriod || rSpend || rImpressions || rClicks || rCtr || rPurchases || rCpp || rRoas || rMessages
    );
    const payload: Omit<ClientAd, "id"> = {
      name: adName.trim(),
      format: adFormat,
      primaryText: adPrimaryText.trim(),
      headline: adHeadline.trim(),
      cta: adCta.trim(),
      url: adUrl.trim(),
      utmParams: adUtm.trim(),
      status: adStatus,
      results: hasResults
        ? {
            period: rPeriod.trim() || "Últimos 30 días",
            spend: rSpend.trim() || undefined,
            impressions: rImpressions.trim() || undefined,
            clicks: rClicks.trim() || undefined,
            ctr: rCtr.trim() || undefined,
            purchases: rPurchases.trim() || undefined,
            costPerPurchase: rCpp.trim() || undefined,
            roas: rRoas.trim() || undefined,
            messages: rMessages.trim() || undefined,
          }
        : undefined,
    };
    if (editingAdId) {
      updateCampaign(campaignId, (c) => ({
        ...c,
        adSets: (c.adSets ?? []).map((as) =>
          as.id === adSetId
            ? {
                ...as,
                ads: (as.ads ?? []).map((item) =>
                  item.id === editingAdId ? { id: item.id, ...payload } : item
                ),
              }
            : as
        ),
      }));
    } else {
      updateCampaign(campaignId, (c) => ({
        ...c,
        adSets: (c.adSets ?? []).map((as) =>
          as.id === adSetId
            ? { ...as, ads: [...(as.ads ?? []), { id: makeId("ad"), ...payload }] }
            : as
        ),
      }));
    }
    resetAdForm();
  };

  return (
    <div className="rounded-[24px] ui-panel p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[var(--ui-accent-ink)]" />
            Campañas, Conjuntos y Anuncios ({visibleCampaigns.length}
            {visibleCampaigns.length !== campaigns.length ? ` de ${campaigns.length}` : ""})
          </h2>
          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
            Estructura completa de Meta Ads: Campaña → Conjuntos (con público) → Anuncios (creativo, UTM y resultados).
          </p>
          {syncError && (
            <p className="text-[10.5px] text-rose-600 dark:text-rose-400 mt-1 font-semibold">
              {syncError}
            </p>
          )}
          {isTokenExpired && !syncError && (
            <p className="text-[10.5px] text-rose-600 dark:text-rose-400 mt-1 font-semibold">
              {META_TOKEN_EXPIRED_UI_MESSAGE} Los datos mostrados son caché histórica hasta que se renueve el token del flavor.
            </p>
          )}
          {!isTokenExpired && metaConfigured === false && !syncError && (
            <p className="text-[10.5px] text-amber-600 dark:text-amber-400 mt-1 font-semibold">
              Sin token de Meta conectado para este flavor. Los datos mostrados son caché histórica hasta que se conecte el token en la configuración de Meta.
            </p>
          )}
          {formatSyncedLabel(metaLastSyncedAt) && (
            <p className="text-[10.5px] text-[var(--text-secondary)] mt-1 font-semibold flex items-center gap-2">
              <span>Actualizado automáticamente: {formatSyncedLabel(metaLastSyncedAt)}</span>
              <span className="inline-flex items-center rounded-full bg-[var(--bg-muted)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                Solo lectura · Meta Ads
              </span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isTokenExpired && (
            <span
              title={`${META_TOKEN_EXPIRED_UI_MESSAGE} Los datos mostrados son caché histórica.`}
              className="keep-light inline-flex items-center gap-1 rounded-full border border-rose-500/45 bg-rose-500/15 px-2.5 py-1 text-[10px] font-extrabold text-rose-700 dark:text-rose-200"
            >
              <AlertCircle className="w-3 h-3 shrink-0" />
              Token de Meta vencido
            </span>
          )}
          {!isTokenExpired && metaConfigured === false && (
            <span
              title="Este workspace todavía no tiene token de Meta conectado. Los datos mostrados son caché histórica; conectá el token desde Integraciones para sincronizar en vivo."
              className="keep-light inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-[10px] font-extrabold text-amber-800 dark:text-amber-200"
            >
              <AlertCircle className="w-3 h-3 shrink-0" />
              Sin token de Meta
            </span>
          )}
          {manualSyncPaused && (
            <span
              title={
                disabledByEnv
                  ? "Refresh manual deshabilitado por configuración del servidor (META_SYNC_DISABLED_FLAVORS)."
                  : "Refresh manual pausado para este workspace."
              }
              className="inline-flex items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2 py-1 text-[10px] font-bold text-[var(--text-secondary)]"
            >
              Refresh manual pausado
            </span>
          )}
          {canSyncMeta && clientId && !manualSyncPaused && (
            <button
              type="button"
              onClick={() => void handleActualizarMeta()}
              disabled={clientSyncing || cooldownSec > 0 || teamSyncBlocked}
              title={
                teamSyncBlockedMessage ||
                (cooldownSec > 0
                  ? `Esperá ${cooldownSec}s (límite por cliente)`
                  : "Actualizar métricas y estructura Meta (7 días)")
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--ui-accent-border)] disabled:opacity-50 cursor-pointer"
            >
              {clientSyncing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              Actualizar
            </button>
          )}
          {buildMetaAdAccountCampaignsUrl(metaAdAccountId) && (
            <a
              href={buildMetaAdAccountCampaignsUrl(metaAdAccountId)!}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[11px] font-bold text-[#3B82F6] hover:opacity-90"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Cuenta en Meta
            </a>
          )}
        </div>
      </div>

      {highlightedChange && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2 text-xs text-[var(--text-primary)]">
          <span>
            Marcado desde Historial Git:{" "}
            <strong className="uppercase">{highlightedChange.changeKind}</strong> ·{" "}
            <strong className="font-bold">{highlightedChange.entityName}</strong>
            {statusFilter === "all" && !onlyDelivering && " (mostrando todas)"}
          </span>
          <button
            type="button"
            onClick={() => setHighlightedChange(null)}
            className="text-[11px] font-bold underline cursor-pointer opacity-80 hover:opacity-100"
          >
            Quitar marca
          </button>
        </div>
      )}

      {hasSyncedMetaCampaigns && (
        <div id="meta-campaigns-panel" className="flex flex-wrap items-center gap-2">
          <SlidingGroup
            role="group"
            aria-label="Filtrar por estado"
            className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/60 p-0.5 text-[11px] font-bold"
          >
            {(
              [
                ["active", "Activas", filterCounts.active],
                ["inactive", "Inactivas", filterCounts.inactive],
                ["all", "Todas", campaigns.length],
              ] as const
            ).map(([id, label, count]) => {
              const active = !onlyMetaIssues && statusFilter === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setOnlyMetaIssues(false);
                    setStatusFilter(id);
                    if (id !== "active") setOnlyDelivering(false);
                  }}
                  className="ui-option inline-flex items-center gap-1 rounded-lg px-2.5 py-1 cursor-pointer"
                >
                  {label}
                  <span className="text-[9.5px] font-extrabold opacity-80 tabular-nums">{count}</span>
                </button>
              );
            })}
          </SlidingGroup>

          <button
            type="button"
            aria-pressed={onlyDelivering && !onlyMetaIssues}
            onClick={() => {
              setOnlyMetaIssues(false);
              setOnlyDelivering((v) => !v);
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold cursor-pointer transition-colors ${
              onlyDelivering && !onlyMetaIssues
                ? "border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                : "border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
            }`}
            title="Mostrar solo campañas activas que realmente tienen entrega (excluye finalizadas por fecha o sin conjuntos/anuncios activos)"
          >
            <span
              className={`size-1.5 rounded-full ${
                onlyDelivering && !onlyMetaIssues ? "bg-emerald-500" : "bg-[var(--text-muted)]"
              }`}
              aria-hidden
            />
            Con entrega
            <span className="text-[10px] font-extrabold tabular-nums opacity-80">
              {filterCounts.delivering}
            </span>
          </button>

          <button
            type="button"
            aria-pressed={onlyMetaIssues}
            onClick={() => setOnlyMetaIssues((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold cursor-pointer transition-colors ${
              onlyMetaIssues
                ? "border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] dark:border-red-500/40 dark:bg-red-950/40 dark:text-red-200"
                : "border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
            }`}
            title="Errores de entrega o en conjuntos/anuncios (como en el Administrador de anuncios)"
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            Solo con errores
            {filterCounts.issues > 0 && (
              <span className="text-[10px] font-extrabold tabular-nums opacity-80">
                {filterCounts.issues}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setAdsNewestFirst((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold cursor-pointer transition-colors ${
              adsNewestFirst
                ? "ui-accent-soft"
                : "border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 text-[var(--text-secondary)] hover:border-[var(--border-strong)]"
            }`}
            title="Orden dentro de cada conjunto, solo anuncios"
          >
            <ArrowDownWideNarrow className="w-3.5 h-3.5 shrink-0" />
            Anuncios: más nuevos primero
          </button>
        </div>
      )}

      {/* Formulario nueva campaña: oculto para Meta Ads (solo lectura); disponible solo al editar una campaña manual */}
      {editingCampaignId && (
        <form
        onSubmit={handleAddCampaign}
        className="rounded-2xl bg-[#FAF8F3] border border-[#E6E2D8] p-3.5 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end"
      >
        <div className="md:col-span-3">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Nombre de campaña
          </label>
          <input
            type="text"
            required
            value={cName}
            onChange={(e) => setCName(e.target.value)}
            placeholder="Ej. Ventas Catálogo Q4"
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Canal
          </label>
          <select
            value={cChannel}
            onChange={(e) => setCChannel(e.target.value as ClientCampaign["channel"])}
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs font-semibold"
          >
            <option value="Meta Ads">Meta Ads</option>
            <option value="Google Ads">Google Ads</option>
            <option value="YouTube">YouTube</option>
            <option value="TikTok Ads">TikTok Ads</option>
            <option value="Mailing">Mailing</option>
          </select>
        </div>
        <div className="md:col-span-3">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Objetivo
          </label>
          <select
            value={cObjective}
            onChange={(e) => setCObjective(e.target.value)}
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs font-semibold"
          >
            {OBJECTIVES.map((obj) => (
              <option key={obj} value={obj}>
                {obj}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            ID externo
          </label>
          <input
            type="text"
            value={cExternalId}
            onChange={(e) => setCExternalId(e.target.value)}
            placeholder="120210..."
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs font-mono"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Presupuesto diario
          </label>
          <input
            type="text"
            value={cDaily}
            onChange={(e) => setCDaily(e.target.value)}
            placeholder="$15.000/día"
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs font-mono"
          />
        </div>
        <div className="md:col-span-3">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Presupuesto mensual
          </label>
          <input
            type="text"
            value={cMonthly}
            onChange={(e) => setCMonthly(e.target.value)}
            placeholder="$450.000/mes"
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs font-mono"
          />
        </div>
        <div className="md:col-span-3">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Fecha inicio
          </label>
          <input
            type="date"
            value={cStart}
            onChange={(e) => setCStart(e.target.value)}
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs font-mono"
          />
        </div>
        <div className="md:col-span-3">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Fecha fin
          </label>
          <input
            type="date"
            value={cEnd}
            onChange={(e) => setCEnd(e.target.value)}
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs font-mono"
          />
        </div>
        <div className="md:col-span-3 flex gap-1.5">
          <button
            type="submit"
            className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-[#141413] text-white py-2 text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> {editingCampaignId ? "Guardar cambios" : "Nueva campaña"}
          </button>
          {editingCampaignId && (
            <button
              type="button"
              onClick={resetCampaignForm}
              className="rounded-xl border border-[#E6E2D8] bg-white px-2.5 py-2 text-xs font-bold text-[#5C5A55] cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
      </form>
      )}

      {/* Árbol de campañas */}
      {campaigns.length === 0 ? (
        <p className="text-xs text-[#9A968E] text-center py-4">
          Sin campañas cargadas todavía.
        </p>
      ) : visibleCampaigns.length === 0 ? (
        <p className="text-xs text-[var(--text-secondary)] text-center py-4">
          Ninguna campaña coincide con los filtros actuales. Probá mostrar completadas o desactivar
          &quot;Solo con errores&quot;.
        </p>
      ) : (
        <div className="space-y-3">
          {visibleCampaigns.map((camp) => {
            const expanded = expandedCampaigns[camp.id] ?? false;
            const adSets = camp.adSets ?? [];
            const totalAds = adSets.reduce((sum, as) => sum + (as.ads?.length ?? 0), 0);
            const campIsNew =
              !camp.metaAbsent && isNewMetaEntity(camp.createdTime);
            const delivery = getCampaignDeliveryState(camp);

            return (
              <motion.div
                key={camp.id}
                layout="position"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className={`rounded-2xl border overflow-hidden transition-colors ${
                  campIsNew
                    ? META_NEW_ENTITY_SURFACE
                    : "border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--bg-surface)]"
                }`}
              >
                <div
                  {...edgeLightProps()}
                  className="ui-edge-light ui-selectable-surface p-3.5 flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-canvas-alt)]/45"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedCampaigns((prev) => ({ ...prev, [camp.id]: !expanded }))
                    }
                    className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                  >
                    <motion.span
                      animate={{ rotate: expanded ? 90 : 0 }}
                      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                      className="grid size-6 shrink-0 place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </motion.span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                          <span className="size-1.5 rounded-full bg-[#3B82F6] shadow-[0_0_6px_#3B82F6]" />
                          Campaña
                        </span>
                        <span className="text-xs font-extrabold text-[var(--text-primary)]">
                          {camp.name}
                        </span>
                        <span className="keep-light rounded-full bg-[#DBEAFE]/70 text-[#1E3A8A] px-2 py-0.2 text-[10px] font-bold">
                          {camp.channel}
                        </span>
                        {camp.objective && (
                          <span
                            className={`rounded-full px-2 py-0.2 text-[10px] font-semibold ${campaignObjectiveBadgeClass(camp.objective)}`}
                          >
                            {camp.objective}
                          </span>
                        )}
                        <span
                          className={`keep-light rounded-full px-2 py-0.2 text-[10px] font-bold ${
                            camp.status === "activa"
                              ? "bg-[#DCFCE7] text-[#14532D]"
                              : "bg-[#F2EFE9] text-[#5C5A55]"
                          }`}
                        >
                          {camp.status}
                        </span>
                        {campIsNew && <MetaNuevoBadge />}
                        {delivery.kind === "ended" && (
                          <span
                            title={delivery.reason}
                            className="keep-light rounded-full bg-[#E5E7EB] text-[#374151] px-2 py-0.2 text-[10px] font-bold"
                          >
                            Finalizada
                          </span>
                        )}
                        {delivery.kind === "error" && (
                          <span
                            title={delivery.reason}
                            className="keep-light inline-flex items-center gap-1 rounded-full bg-[#FEE2E2] text-[#991B1B] px-2 py-0.2 text-[10px] font-bold"
                          >
                            <AlertCircle className="w-3 h-3" />
                            Error de entrega
                          </span>
                        )}
                        {delivery.kind === "no_delivery" && (
                          <span
                            title={delivery.reason}
                            className="keep-light inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] text-[#92400E] px-2 py-0.2 text-[10px] font-bold"
                          >
                            <AlertCircle className="w-3 h-3" />
                            Sin entrega
                          </span>
                        )}
                        {delivery.kind === "delivering" && camp.status === "activa" && delivery.reason && (
                          <span
                            title={delivery.reason}
                            className="keep-light inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] text-[#92400E] px-2 py-0.2 text-[10px] font-bold"
                          >
                            <AlertCircle className="w-3 h-3" />
                            Revisar entrega
                          </span>
                        )}
                      </div>
                      <p className="text-[10.5px] text-[var(--text-secondary)] mt-0.5 font-mono">
                        {[
                          camp.externalId ? `ID: ${camp.externalId}` : "",
                          formatCreatedDate(camp.createdTime)
                            ? `Creada: ${formatCreatedDate(camp.createdTime)}`
                            : "",
                          camp.dailyBudget ? `Diario: ${camp.dailyBudget}` : "",
                          camp.monthlyBudget ? `Mensual: ${camp.monthlyBudget}` : "",
                          camp.startDate ? `${camp.startDate}${camp.endDate ? ` → ${camp.endDate}` : ""}` : "",
                          ...metaSevenDayMetricParts(camp, camp.objective),
                          `${adSets.length} conjuntos · ${totalAds} anuncios`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                  {clientId && (
                    <ShareMetaToChatButton
                      compact
                      clientId={clientId}
                      clientName={clientName}
                      title={`Campaña: ${camp.name}`}
                      summary={[
                        camp.objective,
                        camp.status,
                        camp.dailyBudget ? `Diario: ${camp.dailyBudget}` : "",
                        ...metaSevenDayMetricParts(camp, camp.objective),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    />
                  )}
                  {camp.externalId && (
                    <MetaAdsManagerLinkButton
                      compact
                      adAccountId={metaAdAccountId}
                      businessId={metaBusinessId}
                      entityLevel="campaign"
                      entityId={camp.externalId}
                    />
                  )}
                  </div>
                  {!camp.metaSynced && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAdSetId(null);
                        setAddingAdSetFor((cur) => (cur === camp.id ? null : camp.id));
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-white border border-[#E6E2D8] hover:border-[#141413] px-2.5 py-1 text-[10.5px] font-bold cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Conjunto
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditCampaign(camp)}
                      title="Editar campaña"
                      className="p-1.5 rounded-lg bg-white border border-[#E6E2D8] hover:border-[#141413] text-[#5C5A55] hover:text-[#141413] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateCampaign(camp.id, (c) => ({
                          ...c,
                          status: c.status === "activa" ? "pausada" : "activa",
                        }))
                      }
                      title={camp.status === "activa" ? "Pausar campaña" : "Activar campaña"}
                      className="p-1.5 rounded-lg bg-white border border-[#E6E2D8] hover:border-[#141413] cursor-pointer"
                    >
                      {camp.status === "activa" ? (
                        <PauseCircle className="w-3.5 h-3.5 text-[#5C5A55]" />
                      ) : (
                        <PlayCircle className="w-3.5 h-3.5 text-[#22C55E]" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onChange(campaigns.filter((c) => c.id !== camp.id))}
                      title="Eliminar campaña"
                      className="p-1.5 rounded-lg bg-white border border-[#E6E2D8] hover:border-[#EF4444] text-[#9A968E] hover:text-[#EF4444] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  )}
                </div>

                <AnimatePresence initial={false}>
                {expanded && (
                  <motion.div
                    key={`camp-body-${camp.id}`}
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden border-t border-[var(--border-subtle)]"
                  >
                  <div className="p-3.5 pl-4 sm:pl-5 space-y-3">
                    {/* Form nuevo conjunto */}
                    {addingAdSetFor === camp.id && (
                      <form
                        onSubmit={(e) => handleAddAdSet(camp.id, e)}
                        className="rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
                      >
                        <div className="sm:col-span-4">
                          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
                            Nombre del conjunto
                          </label>
                          <input
                            type="text"
                            required
                            value={asName}
                            onChange={(e) => setAsName(e.target.value)}
                            placeholder="Ej. Conjunto Intereses Frío"
                            className="w-full rounded-lg bg-white border border-[#E6E2D8] px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div className="sm:col-span-4">
                          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
                            Público
                          </label>
                          {audiences.length > 0 ? (
                            <select
                              value={asAudienceId}
                              onChange={(e) => setAsAudienceId(e.target.value)}
                              className="w-full rounded-lg bg-white border border-[#E6E2D8] px-2.5 py-1.5 text-xs"
                            >
                              <option value="">Elegir público guardado…</option>
                              {audiences.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.name} ({a.type})
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="text"
                              value={asAudienceLabel}
                              onChange={(e) => setAsAudienceLabel(e.target.value)}
                              placeholder="Ej. Mujeres 25-45 CABA"
                              className="w-full rounded-lg bg-white border border-[#E6E2D8] px-2.5 py-1.5 text-xs"
                            />
                          )}
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
                            Diario
                          </label>
                          <input
                            type="text"
                            value={asDaily}
                            onChange={(e) => setAsDaily(e.target.value)}
                            placeholder="$5.000"
                            className="w-full rounded-lg bg-white border border-[#E6E2D8] px-2.5 py-1.5 text-xs font-mono"
                          />
                        </div>
                        <div className="sm:col-span-2 flex gap-1">
                          <button
                            type="submit"
                            className="flex-1 rounded-lg bg-[#141413] text-white py-1.5 text-xs font-bold cursor-pointer"
                          >
                            {editingAdSetId ? "Actualizar" : "Guardar"}
                          </button>
                          <button
                            type="button"
                            onClick={resetAdSetForm}
                            className="rounded-lg border border-[#E6E2D8] bg-white px-2 text-xs font-bold text-[#5C5A55] cursor-pointer"
                          >
                            ✕
                          </button>
                        </div>
                      </form>
                    )}

                    {adSets.length === 0 ? (
                      <p className="text-[11px] text-[#9A968E] px-1">
                        Sin conjuntos de anuncios todavía. Usá «+ Conjunto» para cargar el árbol.
                      </p>
                    ) : (
                      adSets.map((adSet) => {
                        const isAddingHere =
                          addingAdFor?.campaignId === camp.id &&
                          addingAdFor?.adSetId === adSet.id;
                        const audienceName =
                          audiences.find((a) => a.id === adSet.audienceId)?.name ??
                          adSet.audienceLabel;

                        const isAdSetExpanded = expandedAdSets[adSet.id] ?? true;
                        const adSetMetricParts = metaSevenDayMetricParts(adSet, camp.objective);
                        const adSetIsNew =
                          !adSet.metaAbsent && isNewMetaEntity(adSet.createdTime);

                        return (
                          <div
                            key={adSet.id}
                            className="relative pl-4 space-y-2 before:content-[''] before:absolute before:left-1 before:top-3 before:bottom-3 before:w-px before:bg-[var(--border-subtle)]"
                          >
                          <div
                            className={`rounded-2xl border p-3 space-y-2.5 ${
                              adSetIsNew
                                ? META_NEW_ENTITY_SURFACE
                                : "border-[var(--border-subtle)] bg-[var(--bg-muted)]/30"
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedAdSets((prev) => ({
                                    ...prev,
                                    [adSet.id]: !isAdSetExpanded,
                                  }))
                                }
                                className="flex flex-wrap items-center gap-1.5 text-left cursor-pointer min-w-0"
                              >
                                <motion.span
                                  animate={{ rotate: isAdSetExpanded ? 90 : 0 }}
                                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                                  className="inline-flex text-[var(--text-muted)]"
                                >
                                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                                </motion.span>
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                                  <span className="size-1.5 rounded-full bg-[#8B5CF6]" />
                                  Conjunto
                                </span>
                                <span className="text-xs font-bold text-[var(--text-primary)]">
                                  {adSet.name}
                                </span>
                                {audienceName && (
                                  <span className="keep-light rounded-full bg-[#E5DEFF]/70 text-[#4C1D95] px-2 py-0.2 text-[10px] font-bold">
                                    Público: {audienceName}
                                  </span>
                                )}
                                {adSet.dailyBudget && (
                                  <span className="text-[10px] font-mono font-semibold text-[var(--text-secondary)]">
                                    {adSet.dailyBudget}
                                  </span>
                                )}
                                <span
                                  className={`keep-light rounded-full px-2 py-0.2 text-[10px] font-bold ${
                                    adSet.status === "activo"
                                      ? "bg-[#DCFCE7] text-[#14532D]"
                                      : "bg-[#F2EFE9] text-[#5C5A55]"
                                  }`}
                                >
                                  {adSet.status}
                                </span>
                                {adSetIsNew && <MetaNuevoBadge />}
                                <span className="text-[10px] font-mono text-[var(--text-muted)]">
                                  · {(adSet.ads ?? []).length} {(adSet.ads ?? []).length === 1 ? "anuncio" : "anuncios"}
                                  {formatCreatedDate(adSet.createdTime)
                                    ? ` · Creada: ${formatCreatedDate(adSet.createdTime)}`
                                    : ""}
                                  {adSetMetricParts.length > 0
                                    ? ` · ${adSetMetricParts.join(" · ")}`
                                    : ""}
                                </span>
                              </button>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {adSet.externalId && (
                                  <MetaAdsManagerLinkButton
                                    compact
                                    adAccountId={metaAdAccountId}
                                    businessId={metaBusinessId}
                                    entityLevel="adset"
                                    entityId={adSet.externalId}
                                    campaignId={camp.externalId}
                                  />
                                )}
                                {clientId && (
                                  <ShareMetaToChatButton
                                    compact
                                    clientId={clientId}
                                    clientName={clientName}
                                    title={`Conjunto: ${adSet.name}`}
                                    summary={[
                                      `Campaña: ${camp.name}`,
                                      audienceName ? `Público: ${audienceName}` : "",
                                      adSet.dailyBudget ?? "",
                                      adSet.status,
                                    ]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  />
                                )}
                                {!adSet.metaSynced && !camp.metaSynced && (
                                <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingAdId(null);
                                    setAddingAdFor(
                                      isAddingHere
                                        ? null
                                        : { campaignId: camp.id, adSetId: adSet.id }
                                    );
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-white border border-[#E6E2D8] hover:border-[#141413] px-2 py-1 text-[10px] font-bold cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" /> Anuncio
                                </button>
                                <button
                                  type="button"
                                  onClick={() => startEditAdSet(camp.id, adSet)}
                                  title="Editar conjunto"
                                  className="p-1 text-[#5C5A55] hover:text-[#141413] cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCampaign(camp.id, (c) => ({
                                      ...c,
                                      adSets: (c.adSets ?? []).map((as) =>
                                        as.id === adSet.id
                                          ? {
                                              ...as,
                                              status:
                                                as.status === "activo" ? "pausado" : "activo",
                                            }
                                          : as
                                      ),
                                    }))
                                  }
                                  className="text-[10px] font-bold text-[#5C5A55] hover:text-[#141413] cursor-pointer px-1"
                                >
                                  {adSet.status === "activo" ? "Pausar" : "Activar"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateCampaign(camp.id, (c) => ({
                                      ...c,
                                      adSets: (c.adSets ?? []).filter((as) => as.id !== adSet.id),
                                    }))
                                  }
                                  className="text-[#9A968E] hover:text-[#EF4444] cursor-pointer"
                                  title="Eliminar conjunto"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                                </>
                                )}
                              </div>
                            </div>

                            {/* Form nuevo anuncio + resultados */}
                            {isAddingHere && (
                              <form
                                onSubmit={(e) => handleAddAd(camp.id, adSet.id, e)}
                                className="rounded-xl bg-white border border-[#E6E2D8] p-3 space-y-2.5"
                              >
                                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                  <input
                                    type="text"
                                    required
                                    value={adName}
                                    onChange={(e) => setAdName(e.target.value)}
                                    placeholder="Nombre del anuncio"
                                    className="sm:col-span-4 rounded-lg border border-[#E6E2D8] px-2.5 py-1.5 text-xs"
                                  />
                                  <select
                                    value={adFormat}
                                    onChange={(e) => setAdFormat(e.target.value as ClientAdFormat)}
                                    className="sm:col-span-3 rounded-lg border border-[#E6E2D8] px-2.5 py-1.5 text-xs font-semibold"
                                  >
                                    {AD_FORMATS.map((f) => (
                                      <option key={f} value={f}>
                                        {f}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="text"
                                    value={adCta}
                                    onChange={(e) => setAdCta(e.target.value)}
                                    placeholder="CTA (ej. Comprar)"
                                    className="sm:col-span-3 rounded-lg border border-[#E6E2D8] px-2.5 py-1.5 text-xs"
                                  />
                                  <select
                                    value={adStatus}
                                    onChange={(e) =>
                                      setAdStatus(e.target.value as ClientAd["status"])
                                    }
                                    className="sm:col-span-2 rounded-lg border border-[#E6E2D8] px-2 py-1.5 text-xs font-semibold"
                                  >
                                    <option value="activo">Activo</option>
                                    <option value="pausado">Pausado</option>
                                    <option value="borrador">Borrador</option>
                                  </select>
                                  <input
                                    type="text"
                                    value={adHeadline}
                                    onChange={(e) => setAdHeadline(e.target.value)}
                                    placeholder="Título del anuncio"
                                    className="sm:col-span-6 rounded-lg border border-[#E6E2D8] px-2.5 py-1.5 text-xs"
                                  />
                                  <input
                                    type="text"
                                    value={adUrl}
                                    onChange={(e) => setAdUrl(e.target.value)}
                                    placeholder="URL destino"
                                    className="sm:col-span-6 rounded-lg border border-[#E6E2D8] px-2.5 py-1.5 text-xs font-mono"
                                  />
                                  <textarea
                                    rows={2}
                                    value={adPrimaryText}
                                    onChange={(e) => setAdPrimaryText(e.target.value)}
                                    placeholder="Texto principal / copy del anuncio..."
                                    className="sm:col-span-7 rounded-lg border border-[#E6E2D8] px-2.5 py-1.5 text-xs"
                                  />
                                  <input
                                    type="text"
                                    value={adUtm}
                                    onChange={(e) => setAdUtm(e.target.value)}
                                    placeholder="Parámetros UTM (utm_source=...)"
                                    className="sm:col-span-5 rounded-lg border border-[#E6E2D8] px-2.5 py-1.5 text-xs font-mono"
                                  />
                                </div>

                                <div className="pt-1 border-t border-[#E6E2D8]">
                                  <p className="text-[10px] font-bold uppercase text-[#5C5A55] mb-1.5">
                                    Resultados (opcional)
                                  </p>
                                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                                    <input
                                      type="text"
                                      value={rPeriod}
                                      onChange={(e) => setRPeriod(e.target.value)}
                                      placeholder="Período (ej. Nov 26)"
                                      className="rounded-lg border border-[#E6E2D8] px-2 py-1 text-[11px]"
                                    />
                                    <input
                                      type="text"
                                      value={rSpend}
                                      onChange={(e) => setRSpend(e.target.value)}
                                      placeholder="Gasto"
                                      className="rounded-lg border border-[#E6E2D8] px-2 py-1 text-[11px] font-mono"
                                    />
                                    <input
                                      type="text"
                                      value={rImpressions}
                                      onChange={(e) => setRImpressions(e.target.value)}
                                      placeholder="Impresiones"
                                      className="rounded-lg border border-[#E6E2D8] px-2 py-1 text-[11px] font-mono"
                                    />
                                    <input
                                      type="text"
                                      value={rClicks}
                                      onChange={(e) => setRClicks(e.target.value)}
                                      placeholder="Clics"
                                      className="rounded-lg border border-[#E6E2D8] px-2 py-1 text-[11px] font-mono"
                                    />
                                    <input
                                      type="text"
                                      value={rCtr}
                                      onChange={(e) => setRCtr(e.target.value)}
                                      placeholder="CTR (%)"
                                      className="rounded-lg border border-[#E6E2D8] px-2 py-1 text-[11px] font-mono"
                                    />
                                    <input
                                      type="text"
                                      value={rPurchases}
                                      onChange={(e) => setRPurchases(e.target.value)}
                                      placeholder="Compras"
                                      className="rounded-lg border border-[#E6E2D8] px-2 py-1 text-[11px] font-mono"
                                    />
                                    <input
                                      type="text"
                                      value={rCpp}
                                      onChange={(e) => setRCpp(e.target.value)}
                                      placeholder="Costo/compra"
                                      className="rounded-lg border border-[#E6E2D8] px-2 py-1 text-[11px] font-mono"
                                    />
                                    <input
                                      type="text"
                                      value={rRoas}
                                      onChange={(e) => setRRoas(e.target.value)}
                                      placeholder="ROAS (ej. 4.2x)"
                                      className="rounded-lg border border-[#E6E2D8] px-2 py-1 text-[11px] font-mono"
                                    />
                                    <input
                                      type="text"
                                      value={rMessages}
                                      onChange={(e) => setRMessages(e.target.value)}
                                      placeholder="Mensajes"
                                      className="rounded-lg border border-[#E6E2D8] px-2 py-1 text-[11px] font-mono"
                                    />
                                    <div className="flex gap-1">
                                      <button
                                        type="submit"
                                        className="flex-1 rounded-lg bg-[#141413] text-white py-1 text-[11px] font-bold cursor-pointer"
                                      >
                                        {editingAdId ? "Actualizar" : "Guardar"}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={resetAdForm}
                                        className="rounded-lg border border-[#E6E2D8] bg-white px-2 text-[11px] font-bold text-[#5C5A55] cursor-pointer"
                                      >
                                        ✕
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </form>
                            )}

                            {/* Lista de anuncios del conjunto */}
                            <AnimatePresence initial={false}>
                            {isAdSetExpanded && (adSet.ads ?? []).length > 0 && (
                              <motion.div
                                key={`adset-ads-${adSet.id}`}
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                                className="overflow-hidden"
                              >
                              <div className="relative pl-4 space-y-2 pt-0.5 before:content-[''] before:absolute before:left-1 before:top-2 before:bottom-2 before:w-px before:bg-[var(--border-subtle)]">
                                {(adsNewestFirst
                                  ? sortClientAdsByCreatedTime(adSet.ads ?? [], "newest_first")
                                  : adSet.ads ?? []
                                ).map((ad) => {
                                  const adIsNew =
                                    !ad.metaAbsent && isNewMetaEntity(ad.createdTime);

                                  const adIsHighlighted = highlightedChange?.targetAdId === ad.id;

                                  return (
                                  <div
                                    key={ad.id}
                                    id={`meta-ad-${ad.id}`}
                                    {...edgeLightProps()}
                                    className={`ui-edge-light ui-selectable-surface rounded-xl border p-3 space-y-1.5 motion-safe:transition-transform duration-200 ease-out motion-safe:hover:-translate-y-0.5 ${
                                      adIsHighlighted
                                        ? "ring-2 ring-amber-400 border-amber-400 bg-amber-500/10 shadow-[0_0_0_3px_rgba(251,191,36,0.22)]"
                                        : adIsNew
                                          ? META_NEW_ENTITY_SURFACE
                                          : "bg-[var(--bg-surface)] border-[var(--border-subtle)]"
                                    }`}
                                  >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                                          <span className="size-1.5 rounded-full bg-[#F59E0B]" />
                                          Anuncio
                                        </span>
                                        <span className="text-xs font-bold text-[var(--text-primary)]">
                                          {ad.name}
                                        </span>
                                        <span className="keep-light rounded-md bg-[#FEF3C7] text-[#92400E] px-1.5 py-0.2 text-[10px] font-bold">
                                          {ad.format}
                                        </span>
                                        {ad.cta && (
                                          <span className="rounded-md bg-[var(--bg-muted)] border border-[var(--border-subtle)] px-1.5 py-0.2 text-[10px] font-semibold text-[var(--text-secondary)]">
                                            CTA: {ad.cta}
                                          </span>
                                        )}
                                        {ad.messageTemplate && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setExpandedTemplateAdIds((prev) => ({
                                                ...prev,
                                                [ad.id]: !prev[ad.id],
                                              }))
                                            }
                                            className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-500/20 cursor-pointer"
                                          >
                                            {expandedTemplateAdIds[ad.id]
                                              ? "Ocultar plantilla"
                                              : "Ver plantilla"}
                                          </button>
                                        )}
                                        <span className="text-[10px] font-bold uppercase text-[var(--text-secondary)]">
                                          · {ad.status}
                                        </span>
                                        {adIsNew && <MetaNuevoBadge />}
                                        {formatCreatedDate(ad.createdTime) && (
                                          <span className="text-[10px] font-mono text-[var(--text-muted)]">
                                            · Creada: {formatCreatedDate(ad.createdTime)}
                                          </span>
                                        )}
                                        {ad.externalId && adCreatorsByExternalId[ad.externalId] && (
                                          <span className="text-[10px] font-semibold text-[var(--text-muted)]">
                                            · Creado por {adCreatorsByExternalId[ad.externalId]}
                                          </span>
                                        )}
                                      </div>

                                      <div className="flex items-center gap-1.5">
                                        {clientId && (
                                          <ShareMetaToChatButton
                                            compact
                                            clientId={clientId}
                                            clientName={clientName}
                                            title={`Anuncio: ${ad.name}`}
                                            summary={[
                                              `Conjunto: ${adSet.name}`,
                                              ad.format,
                                              ad.status,
                                              ad.results?.spend ? `Gasto: ${ad.results.spend}` : "",
                                            ]
                                              .filter(Boolean)
                                              .join(" · ")}
                                          />
                                        )}
                                        {ad.primaryText && (
                                          <button
                                            type="button"
                                            onClick={() => copyText(ad.id, ad.primaryText)}
                                            className="inline-flex items-center gap-1 rounded-md border border-[#E6E2D8] px-2 py-0.5 text-[10px] font-bold cursor-pointer"
                                          >
                                            {copiedId === ad.id ? (
                                              <>
                                                <Check className="w-2.5 h-2.5 text-[#22C55E]" /> Copy
                                              </>
                                            ) : (
                                              <>
                                                <Copy className="w-2.5 h-2.5" /> Copy
                                              </>
                                            )}
                                          </button>
                                        )}
                                        {ad.externalId ? (
                                          <MetaAdsManagerLinkButton
                                            compact
                                            adAccountId={metaAdAccountId}
                                            businessId={metaBusinessId}
                                            entityLevel="ad"
                                            entityId={ad.externalId}
                                            campaignId={camp.externalId}
                                            adsetId={adSet.externalId}
                                          />
                                        ) : (
                                          ad.url && (
                                            <a
                                              href={
                                                /^https?:\/\//i.test(ad.url)
                                                  ? ad.url
                                                  : `https://${ad.url}`
                                              }
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              title={ad.url}
                                              className="text-[#3B82F6] hover:opacity-80"
                                            >
                                              <ExternalLink className="w-3.5 h-3.5" />
                                            </a>
                                          )
                                        )}
                                        {!ad.metaSynced && !adSet.metaSynced && !camp.metaSynced && (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() => startEditAd(camp.id, adSet.id, ad)}
                                              className="p-0.5 text-[#5C5A55] hover:text-[#141413] cursor-pointer"
                                              title="Editar anuncio y resultados"
                                            >
                                              <Pencil className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                updateCampaign(camp.id, (c) => ({
                                                  ...c,
                                                  adSets: (c.adSets ?? []).map((as) =>
                                                    as.id === adSet.id
                                                      ? {
                                                          ...as,
                                                          ads: (as.ads ?? []).filter((item) => item.id !== ad.id),
                                                        }
                                                      : as
                                                  ),
                                                }))
                                              }
                                              className="text-[#9A968E] hover:text-[#EF4444] cursor-pointer"
                                              title="Eliminar anuncio"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          </>
                                        )}
                                        {ad.cta && ad.externalId && (
                                          <span className="sr-only">{ad.externalId}</span>
                                        )}
                                      </div>
                                    </div>

                                    {ad.messageTemplate && expandedTemplateAdIds[ad.id] && (
                                      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 space-y-1.5">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <span className="text-[11px] font-bold text-[var(--text-primary)]">
                                            {ad.messageTemplate.name ?? "Plantilla de mensaje"}
                                          </span>
                                          <div className="flex items-center gap-1.5">
                                            {ad.messageTemplate.source && (
                                              <span className="rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase text-[var(--text-muted)]">
                                                {ad.messageTemplate.source}
                                              </span>
                                            )}
                                            {ad.messageTemplate.id && (
                                              <span className="text-[9.5px] font-mono text-[var(--text-muted)]">
                                                ID: {ad.messageTemplate.id}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                        {ad.messageTemplate.text && (
                                          <p className="text-[11px] text-[var(--text-secondary)] whitespace-pre-wrap">
                                            {ad.messageTemplate.text}
                                          </p>
                                        )}
                                        {ad.messageTemplate.iceBreakers &&
                                          ad.messageTemplate.iceBreakers.length > 0 && (
                                            <ul className="flex flex-wrap gap-1 pt-1">
                                              {ad.messageTemplate.iceBreakers.map((faq) => (
                                                <li
                                                  key={faq}
                                                  className="rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]"
                                                >
                                                  {faq}
                                                </li>
                                              ))}
                                            </ul>
                                          )}
                                      </div>
                                    )}

                                    {(ad.creativeThumbnailUrl ||
                                      ad.creativeImageUrl ||
                                      ad.metaCreativeId ||
                                      ad.headline ||
                                      ad.primaryText) && (
                                      <div className="flex gap-2.5 pt-0.5">
                                        <AdCreativeThumbnail ad={ad} clientName={clientName} />
                                        <div className="min-w-0 flex-1 space-y-0.5">
                                          {ad.headline && (
                                            <p className="text-[11px] font-bold text-[var(--text-primary)] line-clamp-2">
                                              {ad.headline}
                                            </p>
                                          )}
                                          {ad.primaryText && (
                                            <p className="text-[11px] text-[var(--text-secondary)] line-clamp-3 whitespace-pre-wrap">
                                              {ad.primaryText}
                                            </p>
                                          )}
                                        </div>
                                      </div>
                                    )}
                                    {ad.messageTemplate && (
                                      <AdMessageTemplateBadge
                                        template={ad.messageTemplate}
                                        clientId={clientId}
                                      />
                                    )}
                                    {ad.utmParams && (
                                      <p className="text-[10px] font-mono text-[var(--text-muted)] truncate">
                                        UTM: {ad.utmParams}
                                      </p>
                                    )}

                                    {ad.results && (
                                      <MetaAdResultsChips
                                        results={ad.results}
                                        objective={camp.objective}
                                      />
                                    )}
                                  </div>
                                );
                                })}
                              </div>
                              </motion.div>
                            )}
                            </AnimatePresence>
                          </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                  </motion.div>
                )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
