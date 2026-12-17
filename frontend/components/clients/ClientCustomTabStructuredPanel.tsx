"use client";

import React, { useMemo, useState } from "react";
import { Layers, Plus, Trash2 } from "lucide-react";
import {
  CUSTOM_TAB_STRUCTURE_SECTIONS,
  GOOGLE_ADS_CAMPAIGN_TYPES,
  type CustomTabManualAd,
  type CustomTabManualCampaign,
  type CustomTabManualKeyword,
  type CustomTabStructureSectionId,
  type CustomTabStructured,
} from "@/lib/types";
import { ClientAudiencesPanel } from "./ClientAudiencesPanel";

function makeId(prefix: string) {
  return `${prefix}_${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)}`;
}

export function suggestStructuredSectionsForTabTitle(title: string): CustomTabStructureSectionId[] {
  if (/google\s*ads/i.test(title)) {
    return ["campaigns", "manualAds", "keywords", "audiences"];
  }
  return [];
}

function emptyStructured(): CustomTabStructured {
  return {
    enabledSections: [],
    campaigns: [],
    manualAds: [],
    keywords: [],
    audiences: [],
  };
}

interface ClientCustomTabStructuredPanelProps {
  tabTitle: string;
  structured: CustomTabStructured | undefined;
  isEditing: boolean;
  onChange: (next: CustomTabStructured) => void;
}

export function ClientCustomTabStructuredPanel({
  tabTitle,
  structured,
  isEditing,
  onChange,
}: ClientCustomTabStructuredPanelProps) {
  const data = structured ?? emptyStructured();
  const enabled = new Set(data.enabledSections ?? []);
  const [pickerOpen, setPickerOpen] = useState(false);

  const availableToAdd = useMemo(
    () => CUSTOM_TAB_STRUCTURE_SECTIONS.filter((s) => !enabled.has(s.id)),
    [enabled],
  );

  const patch = (partial: Partial<CustomTabStructured>) => {
    onChange({ ...emptyStructured(), ...data, ...partial });
  };

  const enableSection = (id: CustomTabStructureSectionId) => {
    const next = new Set(enabled);
    next.add(id);
    patch({ enabledSections: [...next] });
    setPickerOpen(false);
  };

  const disableSection = (id: CustomTabStructureSectionId) => {
    const next = new Set(enabled);
    next.delete(id);
    patch({ enabledSections: [...next] });
  };

  if (enabled.size === 0 && !isEditing) return null;

  return (
    <div className="space-y-4">
      {isEditing && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-[var(--text-muted)] inline-flex items-center gap-1">
            <Layers className="w-3.5 h-3.5" /> Bloques estructurados
          </span>
          {enabled.size === 0 && (
            <button
              type="button"
              onClick={() => {
                const suggested = suggestStructuredSectionsForTabTitle(tabTitle);
                if (suggested.length) patch({ enabledSections: suggested });
              }}
              className="text-[11px] font-bold text-[var(--accent-primary)] hover:underline cursor-pointer"
            >
              Activar plantilla {/google\s*ads/i.test(tabTitle) ? "Google Ads" : ""}
            </button>
          )}
          <div className="relative">
            <button
              type="button"
              onClick={() => setPickerOpen((v) => !v)}
              disabled={availableToAdd.length === 0}
              className="inline-flex items-center gap-1 rounded-full border border-dashed border-[var(--border-strong)] px-3 py-1 text-[11px] font-bold text-[var(--text-secondary)] hover:border-[var(--accent-primary)] cursor-pointer disabled:opacity-40"
            >
              <Plus className="w-3 h-3" /> Agregar bloque
            </button>
            {pickerOpen && availableToAdd.length > 0 && (
              <div className="absolute left-0 top-full z-20 mt-1 min-w-[180px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-lg py-1">
                {availableToAdd.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => enableSection(s.id)}
                    className="block w-full text-left px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)] cursor-pointer"
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {enabled.has("campaigns") && (
        <CampaignsBlock
          campaigns={data.campaigns ?? []}
          isEditing={isEditing}
          onChange={(campaigns) => patch({ campaigns })}
          onRemoveSection={isEditing ? () => disableSection("campaigns") : undefined}
        />
      )}
      {enabled.has("manualAds") && (
        <ManualAdsBlock
          campaigns={data.campaigns ?? []}
          ads={data.manualAds ?? []}
          isEditing={isEditing}
          onChange={(manualAds) => patch({ manualAds })}
          onRemoveSection={isEditing ? () => disableSection("manualAds") : undefined}
        />
      )}
      {enabled.has("keywords") && (
        <KeywordsBlock
          keywords={data.keywords ?? []}
          isEditing={isEditing}
          onChange={(keywords) => patch({ keywords })}
          onRemoveSection={isEditing ? () => disableSection("keywords") : undefined}
        />
      )}
      {enabled.has("audiences") && (
        <section className="space-y-2">
          {isEditing && (
            <RemoveSectionButton
              label="Quitar bloque Públicos"
              onClick={() => disableSection("audiences")}
            />
          )}
          <ClientAudiencesPanel
            audiences={data.audiences ?? []}
            onChange={(audiences) => patch({ audiences })}
          />
        </section>
      )}
    </div>
  );
}

function RemoveSectionButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-[10px] font-bold text-rose-600 hover:underline cursor-pointer"
    >
      {label}
    </button>
  );
}

function SectionHeader({
  title,
  onRemove,
}: {
  title: string;
  onRemove?: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
        {title}
      </h3>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="text-[10px] font-bold text-rose-600 cursor-pointer"
        >
          Quitar bloque
        </button>
      )}
    </div>
  );
}

function inputClass() {
  return "w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]";
}

function CampaignsBlock({
  campaigns,
  isEditing,
  onChange,
  onRemoveSection,
}: {
  campaigns: CustomTabManualCampaign[];
  isEditing: boolean;
  onChange: (c: CustomTabManualCampaign[]) => void;
  onRemoveSection?: () => void;
}) {
  const add = () => {
    onChange([
      ...campaigns,
      {
        id: makeId("gc"),
        name: "",
        type: "Search",
        status: "activa",
      },
    ]);
  };

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/20 p-4 space-y-3">
      <SectionHeader title={`Campañas (${campaigns.length})`} onRemove={onRemoveSection} />
      {campaigns.map((c) => (
        <div
          key={c.id}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 grid grid-cols-1 md:grid-cols-12 gap-2"
        >
          <input
            className={`md:col-span-4 ${inputClass()}`}
            value={c.name}
            disabled={!isEditing}
            placeholder="Nombre de campaña"
            onChange={(e) =>
              onChange(campaigns.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)))
            }
          />
          <select
            className={`md:col-span-2 ${inputClass()}`}
            value={c.type}
            disabled={!isEditing}
            onChange={(e) =>
              onChange(campaigns.map((x) => (x.id === c.id ? { ...x, type: e.target.value } : x)))
            }
          >
            {GOOGLE_ADS_CAMPAIGN_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select
            className={`md:col-span-2 ${inputClass()}`}
            value={c.status}
            disabled={!isEditing}
            onChange={(e) =>
              onChange(
                campaigns.map((x) =>
                  x.id === c.id
                    ? { ...x, status: e.target.value as CustomTabManualCampaign["status"] }
                    : x,
                ),
              )
            }
          >
            <option value="activa">Activa</option>
            <option value="pausada">Pausada</option>
            <option value="borrador">Borrador</option>
          </select>
          <input
            className={`md:col-span-2 ${inputClass()}`}
            value={c.dailyBudget ?? ""}
            disabled={!isEditing}
            placeholder="Presup. diario"
            onChange={(e) =>
              onChange(
                campaigns.map((x) => (x.id === c.id ? { ...x, dailyBudget: e.target.value } : x)),
              )
            }
          />
          {isEditing && (
            <button
              type="button"
              onClick={() => onChange(campaigns.filter((x) => x.id !== c.id))}
              className="md:col-span-1 text-rose-500 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
          <input
            className={`md:col-span-12 ${inputClass()}`}
            value={c.notes ?? ""}
            disabled={!isEditing}
            placeholder="Notas"
            onChange={(e) =>
              onChange(campaigns.map((x) => (x.id === c.id ? { ...x, notes: e.target.value } : x)))
            }
          />
        </div>
      ))}
      {isEditing && (
        <button
          type="button"
          onClick={add}
          className="text-xs font-bold text-[var(--accent-primary)] cursor-pointer"
        >
          + Campaña
        </button>
      )}
    </section>
  );
}

function ManualAdsBlock({
  campaigns,
  ads,
  isEditing,
  onChange,
  onRemoveSection,
}: {
  campaigns: CustomTabManualCampaign[];
  ads: CustomTabManualAd[];
  isEditing: boolean;
  onChange: (a: CustomTabManualAd[]) => void;
  onRemoveSection?: () => void;
}) {
  const add = () => {
    onChange([
      ...ads,
      { id: makeId("ga"), name: "", status: "activo", campaignId: campaigns[0]?.id },
    ]);
  };

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/20 p-4 space-y-3">
      <SectionHeader title={`Grupos / Anuncios (${ads.length})`} onRemove={onRemoveSection} />
      {ads.map((ad) => (
        <div
          key={ad.id}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
            <input
              className={`md:col-span-4 ${inputClass()}`}
              value={ad.name}
              disabled={!isEditing}
              placeholder="Nombre del grupo / anuncio"
              onChange={(e) =>
                onChange(ads.map((x) => (x.id === ad.id ? { ...x, name: e.target.value } : x)))
              }
            />
            {campaigns.length > 0 && (
              <select
                className={`md:col-span-3 ${inputClass()}`}
                value={ad.campaignId ?? ""}
                disabled={!isEditing}
                onChange={(e) =>
                  onChange(
                    ads.map((x) =>
                      x.id === ad.id ? { ...x, campaignId: e.target.value || undefined } : x,
                    ),
                  )
                }
              >
                <option value="">Sin campaña</option>
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name || "Sin nombre"}
                  </option>
                ))}
              </select>
            )}
            <select
              className={`md:col-span-2 ${inputClass()}`}
              value={ad.status}
              disabled={!isEditing}
              onChange={(e) =>
                onChange(
                  ads.map((x) =>
                    x.id === ad.id
                      ? { ...x, status: e.target.value as CustomTabManualAd["status"] }
                      : x,
                  ),
                )
              }
            >
              <option value="activo">Activo</option>
              <option value="pausado">Pausado</option>
              <option value="borrador">Borrador</option>
            </select>
            {isEditing && (
              <button
                type="button"
                onClick={() => onChange(ads.filter((x) => x.id !== ad.id))}
                className="md:col-span-1 text-rose-500 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
          <textarea
            className={`${inputClass()} min-h-[56px]`}
            value={ad.headlines ?? ""}
            disabled={!isEditing}
            placeholder="Headlines (uno por línea)"
            onChange={(e) =>
              onChange(ads.map((x) => (x.id === ad.id ? { ...x, headlines: e.target.value } : x)))
            }
          />
          <textarea
            className={`${inputClass()} min-h-[56px]`}
            value={ad.descriptions ?? ""}
            disabled={!isEditing}
            placeholder="Descriptions"
            onChange={(e) =>
              onChange(
                ads.map((x) => (x.id === ad.id ? { ...x, descriptions: e.target.value } : x)),
              )
            }
          />
          <input
            className={inputClass()}
            value={ad.finalUrl ?? ""}
            disabled={!isEditing}
            placeholder="URL final"
            onChange={(e) =>
              onChange(ads.map((x) => (x.id === ad.id ? { ...x, finalUrl: e.target.value } : x)))
            }
          />
        </div>
      ))}
      {isEditing && (
        <button type="button" onClick={add} className="text-xs font-bold text-[var(--accent-primary)] cursor-pointer">
          + Grupo / Anuncio
        </button>
      )}
    </section>
  );
}

function KeywordsBlock({
  keywords,
  isEditing,
  onChange,
  onRemoveSection,
}: {
  keywords: CustomTabManualKeyword[];
  isEditing: boolean;
  onChange: (k: CustomTabManualKeyword[]) => void;
  onRemoveSection?: () => void;
}) {
  const add = () => {
    onChange([
      ...keywords,
      { id: makeId("kw"), keyword: "", matchType: "phrase", negative: false },
    ]);
  };

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-muted)]/20 p-4 space-y-3">
      <SectionHeader title={`Keywords (${keywords.length})`} onRemove={onRemoveSection} />
      {keywords.map((kw) => (
        <div
          key={kw.id}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 grid grid-cols-1 md:grid-cols-12 gap-2 items-center"
        >
          <input
            className={`md:col-span-4 ${inputClass()}`}
            value={kw.keyword}
            disabled={!isEditing}
            placeholder="Keyword"
            onChange={(e) =>
              onChange(keywords.map((x) => (x.id === kw.id ? { ...x, keyword: e.target.value } : x)))
            }
          />
          <select
            className={`md:col-span-2 ${inputClass()}`}
            value={kw.matchType}
            disabled={!isEditing}
            onChange={(e) =>
              onChange(
                keywords.map((x) =>
                  x.id === kw.id
                    ? { ...x, matchType: e.target.value as CustomTabManualKeyword["matchType"] }
                    : x,
                ),
              )
            }
          >
            <option value="broad">Broad</option>
            <option value="phrase">Phrase</option>
            <option value="exact">Exact</option>
          </select>
          <label className="md:col-span-2 inline-flex items-center gap-1.5 text-[11px] font-bold">
            <input
              type="checkbox"
              disabled={!isEditing}
              checked={Boolean(kw.negative)}
              onChange={(e) =>
                onChange(
                  keywords.map((x) => (x.id === kw.id ? { ...x, negative: e.target.checked } : x)),
                )
              }
            />
            Negativa
          </label>
          <input
            className={`md:col-span-3 ${inputClass()}`}
            value={kw.notes ?? ""}
            disabled={!isEditing}
            placeholder="Notas"
            onChange={(e) =>
              onChange(keywords.map((x) => (x.id === kw.id ? { ...x, notes: e.target.value } : x)))
            }
          />
          {isEditing && (
            <button
              type="button"
              onClick={() => onChange(keywords.filter((x) => x.id !== kw.id))}
              className="text-rose-500 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      ))}
      {isEditing && (
        <button type="button" onClick={add} className="text-xs font-bold text-[var(--accent-primary)] cursor-pointer">
          + Keyword
        </button>
      )}
    </section>
  );
}