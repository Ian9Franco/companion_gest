"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Megaphone,
  Plus,
  Sliders,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { AdsTrackingEntry, Client } from "@/lib/types";
import { ClientMetaCampaignsPanel } from "./ClientMetaCampaignsPanel";
import { ClientBudgetIntegrationsPanel } from "./ClientBudgetIntegrationsPanel";
import { ClientMetaAdsMetricsPanel } from "./ClientMetaAdsMetricsPanel";
import { ClientMetaAdsAgencyInsightsPanel } from "./ClientMetaAdsAgencyInsightsPanel";
import { ClientMetaAdAccountsPanel } from "./ClientMetaAdAccountsPanel";
import { ClientMetaAdsErrorBoundary } from "./ClientMetaAdsErrorBoundary";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { useAppStore } from "@/lib/store";
import { META_SYNCED_EVENT } from "@/lib/meta/metaCache";
import { fetchClientDossier } from "@/lib/clients/refreshClientDossier";

const makeId = (prefix: string) =>
  `${prefix}_${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)}`;

interface ClientDossierMarketingTabProps {
  client: Client;
  isEditing: boolean;
  authorName?: string;
  isAppAdmin?: boolean;
  onUpdateDossier: (next: Client["dossier"]) => void;
}

/**
 * Solapa única "Marketing & Ads" (sin sub-pestañas ocultas):
 * - Franja superior ejecutiva con Presupuesto e IDs de integración copiables en 1 clic.
 * - Módulos progresivos: solo se muestran los que el cliente usa (o los que el usuario agrega).
 * - Bitácora fechada de cambios/seguimiento de Ads.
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
  const [openModules, setOpenModules] = useState<{
    budget?: boolean;
    log?: boolean;
  }>({});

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
    void (async () => {
      const { data } = await supabase
        .from("client_ad_account_links")
        .select("external_account_id")
        .eq("client_id", client.id)
        .eq("source", "meta")
        .eq("active", true)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!cancelled && data?.external_account_id) {
        setLinkedMetaAdAccountId(String(data.external_account_id));
      }
    })();
    return () => {
      cancelled = true;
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
  const campaigns = dossier.activeCampaigns ?? [];
  const trackingLinks = dossier.trackingLinks ?? [];
  const adsLog = dossier.adsTracking ?? [];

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
      trackingLinks.length > 0
  );

  const showBudgetPanel = Boolean(openModules.budget || (isEditing && !hasBudgetOrIntegrations));
  const showLog = Boolean(adsLog.length > 0 || openModules.log || isEditing);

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

  return (
    <div className="space-y-5">
      {/* 1. Franja ejecutiva: Presupuesto + IDs copiables */}
      <section className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5" /> Presupuesto & Accesos Ads
          </h3>
          <button
            type="button"
            onClick={() => setOpenModules((m) => ({ ...m, budget: !m.budget }))}
            className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] cursor-pointer"
          >
            <Sliders className="w-3 h-3" />
            <span>{showBudgetPanel ? "Ocultar editor" : "Configurar presupuesto / IDs / UTMs"}</span>
          </button>
        </div>

        {/* Resumen rápido en lectura */}
        {hasBudgetOrIntegrations && !showBudgetPanel && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3">
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Presupuesto total
                </p>
                <p className="text-sm font-extrabold text-[var(--text-primary)] mt-0.5">
                  {budget?.totalAmount
                    ? `${budget.currency ?? "ARS"} ${budget.totalAmount.toLocaleString("es-AR")}`
                    : dossier.marketingBudget || "Sin definir"}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3">
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Diario
                </p>
                <p className="text-sm font-extrabold text-[var(--text-primary)] mt-0.5">
                  {budget?.dailyAmount
                    ? `${budget.currency ?? "ARS"} ${budget.dailyAmount.toLocaleString("es-AR")}`
                    : "—"}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3">
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Gastado a la fecha
                </p>
                <p className="text-sm font-extrabold text-[var(--text-primary)] mt-0.5">
                  {budget?.spentToDate != null
                    ? `${budget.currency ?? "ARS"} ${budget.spentToDate.toLocaleString("es-AR")}`
                    : "—"}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3">
                <p className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                  Campañas activas
                </p>
                <p className="text-sm font-extrabold text-[var(--text-primary)] mt-0.5">
                  {campaigns.filter((c) => c.status === "activa").length} / {campaigns.length}
                </p>
              </div>
            </div>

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
          </div>
        )}

        {showBudgetPanel && (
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
        )}
      </section>

      <ClientMetaAdsErrorBoundary>
        {/* Métricas automáticas Meta (Business Portfolio) */}
        <ClientMetaAdsMetricsPanel clientId={client.id} />

        <ClientMetaAdsAgencyInsightsPanel clientId={client.id} dossier={dossier} />

        {/* Campañas, Conjuntos y Anuncios. El historial de cambios de
            Meta Ads vive unificado en el Historial Git lateral. */}
        <section className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5">
          <ClientMetaCampaignsPanel
            metaAdAccountId={integrations?.adAccountId ?? linkedMetaAdAccountId}
            metaBusinessId={integrations?.businessId}
            clientId={client.id}
            clientName={client.name}
            campaigns={campaigns}
            audiences={dossier.audiences ?? []}
            metaLastSyncedAt={dossier.metaCampaignsLastSyncedAt}
            canSyncMeta={Boolean(linkedMetaAdAccountId || integrations?.adAccountId)}
            onChange={(activeCampaigns) => onUpdateDossier({ ...dossier, activeCampaigns })}
          />
        </section>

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
        <section className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-3">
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
