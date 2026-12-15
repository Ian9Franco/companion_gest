"use client";

import React, { useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  Wallet,
} from "lucide-react";
import {
  ClientIntegrations,
  ClientStructuredBudget,
  ClientTrackingLink,
  buildTrackedUrl,
} from "@/lib/types";

function makeId(prefix: string) {
  return `${prefix}_${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)}`;
}

function formatMoney(amount: number | undefined, currency: string): string {
  if (amount == null || !Number.isFinite(amount)) return "—";
  return new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

interface ClientBudgetIntegrationsPanelProps {
  budget?: ClientStructuredBudget;
  legacyMarketingBudget?: string;
  integrations?: ClientIntegrations;
  trackingLinks: ClientTrackingLink[];
  onChangeBudget: (next: ClientStructuredBudget) => void;
  onChangeIntegrations: (next: ClientIntegrations) => void;
  onChangeTrackingLinks: (next: ClientTrackingLink[]) => void;
}

const INTEGRATION_FIELDS: {
  key: keyof ClientIntegrations;
  label: string;
  placeholder: string;
}[] = [
  { key: "businessId", label: "Meta Business ID", placeholder: "Ej. 123456789012345" },
  { key: "adAccountId", label: "Cuenta Publicitaria (act_)", placeholder: "Ej. act_9876543210" },
  { key: "pixelId", label: "ID del Píxel / Dataset", placeholder: "Ej. 456789123456" },
  { key: "catalogId", label: "ID de Catálogo", placeholder: "Ej. 789123456789" },
  { key: "verifiedDomain", label: "Dominio verificado", placeholder: "Ej. tienda.com.ar" },
  { key: "tiendanubeStoreId", label: "ID Tienda Tiendanube", placeholder: "Ej. 1029384" },
];

/**
 * Panel estructurado para Presupuesto de Pauta (con avance y restante),
 * Integraciones técnicas (Meta Business, Píxel, Catálogo, Tiendanube) con copia en 1 clic,
 * y generador/listado de Links con parámetros UTM.
 */
export function ClientBudgetIntegrationsPanel({
  budget,
  legacyMarketingBudget,
  integrations,
  trackingLinks,
  onChangeBudget,
  onChangeIntegrations,
  onChangeTrackingLinks,
}: ClientBudgetIntegrationsPanelProps) {
  const currentBudget: ClientStructuredBudget = budget ?? {
    currency: "ARS",
    confirmed: false,
  };
  const currentInt: ClientIntegrations = integrations ?? {};

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [linkLabel, setLinkLabel] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkSource, setLinkSource] = useState("meta");
  const [linkMedium, setLinkMedium] = useState("paid_social");
  const [linkCampaign, setLinkCampaign] = useState("");

  const copyText = (key: string, text: string) => {
    if (!text) return;
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 1800);
  };

  const patchBudget = (patch: Partial<ClientStructuredBudget>) => {
    onChangeBudget({ ...currentBudget, ...patch });
  };

  const patchInt = (key: keyof ClientIntegrations, value: string) => {
    onChangeIntegrations({ ...currentInt, [key]: value });
  };

  const total = currentBudget.totalAmount ?? 0;
  const spent = currentBudget.spentToDate ?? 0;
  const remaining = total > 0 ? Math.max(0, total - spent) : 0;
  const pct = total > 0 ? Math.min(100, Math.round((spent / total) * 100)) : 0;

  const resetLinkForm = () => {
    setEditingLinkId(null);
    setLinkLabel("");
    setLinkUrl("");
    setLinkSource("meta");
    setLinkMedium("paid_social");
    setLinkCampaign("");
  };

  const startEditLink = (link: ClientTrackingLink) => {
    setEditingLinkId(link.id);
    setLinkLabel(link.label);
    setLinkUrl(link.url);
    setLinkSource(link.source);
    setLinkMedium(link.medium);
    setLinkCampaign(link.campaign);
  };

  const handleAddLink = (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkLabel.trim() || !linkUrl.trim()) return;
    const payload = {
      label: linkLabel.trim(),
      url: linkUrl.trim(),
      source: linkSource.trim(),
      medium: linkMedium.trim(),
      campaign: linkCampaign.trim(),
    };
    if (editingLinkId) {
      onChangeTrackingLinks(
        trackingLinks.map((l) => (l.id === editingLinkId ? { ...l, ...payload } : l))
      );
    } else {
      onChangeTrackingLinks([...trackingLinks, { id: makeId("utm"), ...payload }]);
    }
    resetLinkForm();
  };

  return (
    <div className="space-y-5">
      {/* 1. Presupuesto Estructurado */}
      <div className="rounded-[24px] ui-panel p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-[var(--ui-accent-ink)]" />
              Presupuesto de Pauta Estructurado
            </h2>
            {legacyMarketingBudget && !currentBudget.totalAmount && (
              <p className="text-[11px] text-[#9A968E] mt-0.5">
                Texto previo: <span className="font-semibold text-[#5C5A55]">{legacyMarketingBudget}</span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => patchBudget({ confirmed: !currentBudget.confirmed })}
            className={`keep-light inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
              currentBudget.confirmed
                ? "bg-[#DCFCE7] text-[#14532D]"
                : "bg-[#FEF3C7] text-[#92400E]"
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {currentBudget.confirmed ? "Presupuesto confirmado" : "Pendiente de confirmación"}
          </button>
        </div>

        {/* Barra de avance visual */}
        {total > 0 && (
          <div className="rounded-2xl bg-[#FAF8F3] border border-[#E6E2D8] p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#141413] tabular-nums">
                Gastado: {formatMoney(spent, currentBudget.currency)}{" "}
                <span className="text-[#5C5A55] font-normal">
                  de {formatMoney(total, currentBudget.currency)} ({pct}%)
                </span>
              </span>
              <span className="font-mono font-bold text-[#14532D] tabular-nums">
                Restante: {formatMoney(remaining, currentBudget.currency)}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-[#E6E2D8] overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${pct}%`,
                  backgroundColor: pct >= 90 ? "#EF4444" : pct >= 70 ? "#F59E0B" : "#22C55E",
                }}
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C5A55] mb-1">
              Moneda
            </label>
            <select
              value={currentBudget.currency}
              onChange={(e) =>
                patchBudget({ currency: e.target.value as ClientStructuredBudget["currency"] })
              }
              className="w-full rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-3 py-2 text-xs font-bold"
            >
              <option value="ARS">ARS ($)</option>
              <option value="USD">USD (US$)</option>
              <option value="EUR">EUR (€)</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C5A55] mb-1">
              Monto total del período
            </label>
            <input
              type="number"
              min={0}
              value={currentBudget.totalAmount ?? ""}
              onChange={(e) =>
                patchBudget({
                  totalAmount: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              placeholder="Ej. 450000"
              className="w-full rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C5A55] mb-1">
              Monto diario
            </label>
            <input
              type="number"
              min={0}
              value={currentBudget.dailyAmount ?? ""}
              onChange={(e) =>
                patchBudget({
                  dailyAmount: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              placeholder="Ej. 15000"
              className="w-full rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C5A55] mb-1">
              Gastado a la fecha
            </label>
            <input
              type="number"
              min={0}
              value={currentBudget.spentToDate ?? ""}
              onChange={(e) =>
                patchBudget({
                  spentToDate: e.target.value ? Number(e.target.value) : undefined,
                })
              }
              placeholder="Ej. 180000"
              className="w-full rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C5A55] mb-1">
              Desde
            </label>
            <input
              type="date"
              value={currentBudget.fromDate ?? ""}
              onChange={(e) => patchBudget({ fromDate: e.target.value || undefined })}
              className="w-full rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C5A55] mb-1">
              Hasta
            </label>
            <input
              type="date"
              value={currentBudget.toDate ?? ""}
              onChange={(e) => patchBudget({ toDate: e.target.value || undefined })}
              className="w-full rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C5A55] mb-1">
              Fecha del dato de gasto
            </label>
            <input
              type="date"
              value={currentBudget.dataDate ?? ""}
              onChange={(e) => patchBudget({ dataDate: e.target.value || undefined })}
              className="w-full rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-3 py-2 text-xs font-mono"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C5A55] mb-1">
              Nota rápida
            </label>
            <input
              type="text"
              value={currentBudget.notes ?? ""}
              onChange={(e) => patchBudget({ notes: e.target.value || undefined })}
              placeholder="Ej. Tarjeta empresa / impuestos aparte"
              className="w-full rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-3 py-2 text-xs"
            />
          </div>
        </div>
      </div>

      {/* 2. Integraciones Meta & Tiendanube */}
      <div className="rounded-[24px] ui-panel p-5 space-y-3.5">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[#3B82F6]" />
          Integraciones Técnicas (Meta Business & Tiendanube)
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {INTEGRATION_FIELDS.map(({ key, label, placeholder }) => {
            const val = currentInt[key] ?? "";
            return (
              <div key={key}>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#5C5A55] mb-1">
                  {label}
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={val}
                    onChange={(e) => patchInt(key, e.target.value)}
                    placeholder={placeholder}
                    className="flex-1 min-w-0 rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-3 py-2 text-xs font-mono"
                  />
                  {val && (
                    <button
                      type="button"
                      onClick={() => copyText(key, val)}
                      title={`Copiar ${label}`}
                      className="w-8 h-8 rounded-xl border border-[#E6E2D8] bg-white hover:border-[#141413] flex items-center justify-center text-[#5C5A55] hover:text-[#141413] cursor-pointer shrink-0 transition-colors"
                    >
                      {copiedKey === key ? (
                        <Check className="w-3.5 h-3.5 text-[#22C55E]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Links con UTM (Tracking Links) */}
      <div className="rounded-[24px] ui-panel p-5 space-y-4">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] flex items-center gap-1.5">
          <Link2 className="w-3.5 h-3.5 text-[#14B8A6]" />
          Links con UTM ({trackingLinks.length})
        </h2>

        <form
          onSubmit={handleAddLink}
          className="rounded-2xl bg-[#FAF8F3] border border-[#E6E2D8] p-3 grid grid-cols-1 md:grid-cols-12 gap-2 items-end"
        >
          <div className="md:col-span-2">
            <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
              Etiqueta
            </label>
            <input
              type="text"
              required
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              placeholder="Ej. Promo Verano"
              className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
              URL destino
            </label>
            <input
              type="text"
              required
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://tienda.com/promo"
              className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs font-mono"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
              utm_source
            </label>
            <input
              type="text"
              value={linkSource}
              onChange={(e) => setLinkSource(e.target.value)}
              placeholder="meta"
              className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs font-mono"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
              utm_medium
            </label>
            <input
              type="text"
              value={linkMedium}
              onChange={(e) => setLinkMedium(e.target.value)}
              placeholder="paid_social"
              className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs font-mono"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
              utm_campaign
            </label>
            <input
              type="text"
              value={linkCampaign}
              onChange={(e) => setLinkCampaign(e.target.value)}
              placeholder="verano_2026"
              className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs font-mono"
            />
          </div>
          <div className="md:col-span-1 flex gap-1">
            <button
              type="submit"
              className="flex-1 inline-flex items-center justify-center rounded-xl bg-[#141413] text-white py-2 text-xs font-bold cursor-pointer"
              title={editingLinkId ? "Guardar cambios" : "Agregar link UTM"}
            >
              {editingLinkId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            </button>
            {editingLinkId && (
              <button
                type="button"
                onClick={resetLinkForm}
                title="Cancelar edición"
                className="rounded-xl border border-[#E6E2D8] bg-white px-2 text-xs font-bold text-[#5C5A55] cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>
        </form>

        {trackingLinks.length === 0 ? (
          <p className="text-xs text-[#9A968E] text-center py-3">
            Todavía no hay links UTM guardados para este cliente.
          </p>
        ) : (
          <div className="space-y-2">
            {trackingLinks.map((link) => {
              const finalUrl = buildTrackedUrl(link);
              return (
                <div
                  key={link.id}
                  className="rounded-2xl border border-[#E6E2D8] bg-[#FAF8F3] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-bold text-[#141413]">{link.label}</span>
                      {link.source && (
                        <span className="keep-light rounded-md bg-[#DBEAFE] text-[#1E3A8A] px-1.5 py-0.2 text-[10px] font-mono font-bold">
                          src:{link.source}
                        </span>
                      )}
                      {link.medium && (
                        <span className="keep-light rounded-md bg-[#E5DEFF] text-[#4C1D95] px-1.5 py-0.2 text-[10px] font-mono font-bold">
                          med:{link.medium}
                        </span>
                      )}
                      {link.campaign && (
                        <span className="keep-light rounded-md bg-[#FEF3C7] text-[#92400E] px-1.5 py-0.2 text-[10px] font-mono font-bold">
                          cmp:{link.campaign}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-[#5C5A55] truncate">{finalUrl}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => copyText(link.id, finalUrl)}
                      className="inline-flex items-center gap-1 rounded-lg bg-white border border-[#E6E2D8] hover:border-[#141413] px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                    >
                      {copiedKey === link.id ? (
                        <>
                          <Check className="w-3 h-3 text-[#22C55E]" /> Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Copiar
                        </>
                      )}
                    </button>
                    <a
                      href={finalUrl}
                      target="_blank"
                      rel="noreferrer"
                      title="Abrir enlace"
                      className="w-7 h-7 rounded-lg bg-white border border-[#E6E2D8] hover:border-[#141413] flex items-center justify-center text-[#5C5A55]"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => startEditLink(link)}
                      title="Editar link"
                      className="w-7 h-7 rounded-lg bg-white border border-[#E6E2D8] hover:border-[#141413] flex items-center justify-center text-[#5C5A55] hover:text-[#141413] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingLinkId === link.id) resetLinkForm();
                        onChangeTrackingLinks(trackingLinks.filter((l) => l.id !== link.id));
                      }}
                      title="Eliminar link"
                      className="w-7 h-7 rounded-lg bg-white border border-[#E6E2D8] hover:border-[#EF4444] flex items-center justify-center text-[#9A968E] hover:text-[#EF4444] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
