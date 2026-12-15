"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Link2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useAppStore } from "@/lib/store";
import {
  CONTENT_TYPES,
  type Client,
  type ClientDossier,
  type ClientPublicationPreset,
  type ContentType,
} from "@/lib/types";
import {
  expandPublicationTemplate,
  propagateSlotUrl,
  PUBLISH_SLOT_SUGGESTIONS,
} from "@/lib/publicationPresets";

const WEEKDAY_LABELS = ["Do", "Lu", "Ma", "Mi", "Ju", "Vi", "Sa"];

function newId() {
  return crypto.randomUUID();
}

export function ClientPublicationPresetsPanel({
  client,
  month,
  year,
}: {
  client: Client;
  month: number;
  year: number;
}) {
  const { tasks, updateClientDossier, updateTaskFields } = useAppStore();
  const [open, setOpen] = useState(true);
  const [copied, setCopied] = useState<string | null>(null);
  const dossier = client.dossier;
  const slots = dossier.publishLinkSlots ?? [];
  const presets = dossier.publicationPresets ?? [];

  const saveDossier = (patch: Partial<ClientDossier>) => {
    updateClientDossier(client.id, { ...dossier, ...patch });
  };

  const copyText = (key: string, value: string) => {
    if (!value.trim()) return;
    void navigator.clipboard?.writeText(value);
    setCopied(key);
    window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 1400);
  };

  const ensureDefaultSlots = () => {
    saveDossier({
      publishLinkSlots: PUBLISH_SLOT_SUGGESTIONS.map((s) => ({
        id: newId(),
        key: s.key,
        label: s.label,
        url: "",
      })),
    });
  };

  const updateSlot = (id: string, url: string) => {
    const next = slots.map((s) => (s.id === id ? { ...s, url } : s));
    saveDossier({ publishLinkSlots: next });
  };

  const propagateLinks = () => {
    const batch = propagateSlotUrl(tasks, client.id, month, year, presets, slots);
    for (const row of batch) {
      updateTaskFields(row.id, { internalNotes: row.internalNotes, notes: row.notes });
    }
  };

  const addPreset = () => {
    const row: ClientPublicationPreset = {
      id: newId(),
      name: "Publicación recurrente",
      weekdays: [5],
      startTime: "19:30",
      internalNotes: "Subir con link a {{slot:publicas}}\n{{hora}} hs",
      platforms: ["IG", "IH"],
      contentType: "Video",
    };
    saveDossier({ publicationPresets: [...presets, row] });
  };

  const updatePreset = (id: string, patch: Partial<ClientPublicationPreset>) => {
    saveDossier({
      publicationPresets: presets.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  };

  const removePreset = (id: string) => {
    saveDossier({ publicationPresets: presets.filter((p) => p.id !== id) });
  };

  const preview = useMemo(() => {
    if (!presets[0]) return "";
    return expandPublicationTemplate(presets[0].internalNotes, slots, presets[0].startTime);
  }, [presets, slots]);

  return (
    <section className="rounded-2xl border border-[#E6E2D8] bg-[#FAF8F3] p-3 space-y-3 text-xs">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 font-bold text-[#141413] cursor-pointer"
      >
        <span className="inline-flex items-center gap-2">
          <Link2 className="w-3.5 h-3.5" />
          Presets de {client.name}
        </span>
        <span className="text-[10px] text-[#9A968E]">{open ? "Ocultar" : "Mostrar"}</span>
      </button>
      {open && (
        <>
          <p className="text-[#5C5A55] leading-relaxed">
            Las rutinas <strong>no crean filas solas</strong>: configurás plantillas aquí y, al pulsar{" "}
            <strong>Entrada</strong> en un día de la agenda, elegís preset (si hay varios) y recién
            ahí nace la pieza con estado <em>borrador</em>. Podés tener varios presets el mismo día.
            Placeholders:{" "}
            <code className="font-mono text-[10px]">{`{{slot:publicas}}`}</code>,{" "}
            <code className="font-mono text-[10px]">{`{{hora}}`}</code>.
          </p>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="font-bold">Enlaces reutilizables</p>
              {slots.length === 0 && (
                <button
                  type="button"
                  onClick={ensureDefaultSlots}
                  className="text-[10px] font-bold text-[#3B82F6] cursor-pointer"
                >
                  Cargar sugeridos
                </button>
              )}
            </div>
            {slots.map((slot) => (
              <div key={slot.id} className="flex flex-wrap items-center gap-1.5">
                <span className="w-20 font-bold text-[#5C5A55]">{slot.label}</span>
                <input
                  value={slot.url}
                  onChange={(e) => updateSlot(slot.id, e.target.value)}
                  placeholder="https://…"
                  className="min-w-0 flex-1 rounded-lg border border-[#E6E2D8] bg-white px-2 py-1.5 font-mono text-[11px]"
                />
                <button
                  type="button"
                  title="Copiar enlace"
                  onClick={() => copyText(slot.id, slot.url)}
                  className="rounded-lg border border-[#E6E2D8] p-1.5 cursor-pointer"
                >
                  {copied === slot.id ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            ))}
            {slots.length > 0 && presets.length > 0 && (
              <button
                type="button"
                onClick={propagateLinks}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#141413] text-white px-3 py-1.5 font-bold cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Actualizar enlaces en piezas del mes
              </button>
            )}
          </div>

          <div className="space-y-2 border-t border-[#E6E2D8] pt-3">
            <div className="flex items-center justify-between">
              <p className="font-bold">Rutinas por día</p>
              <button
                type="button"
                onClick={addPreset}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2D8] px-2 py-1 font-bold cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Agregar
              </button>
            </div>
            {presets.map((preset) => (
              <div key={preset.id} className="rounded-xl border border-[#E6E2D8] bg-white p-2.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <input
                    value={preset.name}
                    onChange={(e) => updatePreset(preset.id, { name: e.target.value })}
                    className="min-w-0 flex-1 font-bold bg-transparent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removePreset(preset.id)}
                    className="rounded-lg p-1 text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {WEEKDAY_LABELS.map((label, day) => {
                    const active = preset.weekdays.includes(day);
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => {
                          const weekdays = active
                            ? preset.weekdays.filter((d) => d !== day)
                            : [...preset.weekdays, day].sort((a, b) => a - b);
                          updatePreset(preset.id, { weekdays });
                        }}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                          active ? "bg-[#141413] text-white" : "bg-[#F2EFE9] text-[#5C5A55]"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="block text-[10px] font-bold text-[#9A968E]">
                    Horario
                    <input
                      type="time"
                      value={preset.startTime}
                      onChange={(e) => updatePreset(preset.id, { startTime: e.target.value })}
                      className="mt-0.5 w-full rounded-lg border border-[#E6E2D8] px-2 py-1"
                    />
                  </label>
                  <label className="block text-[10px] font-bold text-[#9A968E]">
                    Tipo de pieza
                    <select
                      value={preset.contentType ?? ""}
                      onChange={(e) =>
                        updatePreset(preset.id, {
                          contentType: (e.target.value || undefined) as ContentType | undefined,
                        })
                      }
                      className="mt-0.5 w-full rounded-lg border border-[#E6E2D8] px-2 py-1 text-[11px] font-bold cursor-pointer"
                    >
                      <option value="">(por defecto)</option>
                      {CONTENT_TYPES.map((ct) => (
                        <option key={ct} value={ct}>
                          {ct}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="block text-[10px] font-bold text-[#9A968E]">
                  Referencia en título (después de la fecha)
                  <input
                    value={preset.referenceSuffix ?? ""}
                    onChange={(e) =>
                      updatePreset(preset.id, { referenceSuffix: e.target.value })
                    }
                    placeholder="Ej. Clip_Blessed-V1.0"
                    className="mt-0.5 w-full rounded-lg border border-[#E6E2D8] px-2 py-1.5 font-mono text-[11px]"
                  />
                </label>
                <label className="block text-[10px] font-bold text-[#9A968E]">
                  Carpeta local (opcional)
                  <input
                    value={preset.localPath ?? ""}
                    onChange={(e) => updatePreset(preset.id, { localPath: e.target.value })}
                    placeholder="\\\\servidor\\carpeta\\Reels"
                    className="mt-0.5 w-full rounded-lg border border-[#E6E2D8] px-2 py-1.5 font-mono text-[11px]"
                  />
                </label>
                <label className="block text-[10px] font-bold text-[#9A968E]">
                  Instructivo interno
                  <textarea
                    rows={3}
                    value={preset.internalNotes}
                    onChange={(e) => updatePreset(preset.id, { internalNotes: e.target.value })}
                    className="mt-0.5 w-full rounded-lg border border-[#E6E2D8] px-2 py-1.5 font-mono text-[11px]"
                  />
                </label>
              </div>
            ))}
            {preview ? (
              <p className="rounded-lg bg-white border border-[#E6E2D8] p-2 text-[10px] text-[#5C5A55] whitespace-pre-wrap">
                Vista previa: {preview}
              </p>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}