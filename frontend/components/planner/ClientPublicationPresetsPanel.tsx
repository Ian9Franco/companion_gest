"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown, Copy, Link2, Plus, RefreshCw, Trash2 } from "lucide-react";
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
  const dossier = client.dossier;
  const slots = dossier.publishLinkSlots ?? [];
  const presets = dossier.publicationPresets ?? [];
  const isConfigured = slots.length > 0 || presets.length > 0;
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const saveDossier = (patch: Partial<ClientDossier>) => {
    updateClientDossier(client.id, { ...dossier, ...patch });
  };

  const copyText = (key: string, value: string) => {
    if (!value.trim()) return;
    void navigator.clipboard?.writeText(value);
    setCopied(key);
    window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 1400);
  };

  const ensureDefaultSlots = (e: React.MouseEvent) => {
    e.stopPropagation();
    saveDossier({
      publishLinkSlots: PUBLISH_SLOT_SUGGESTIONS.map((s) => ({
        id: newId(),
        key: s.key,
        label: s.label,
        url: "",
      })),
    });
    setOpen(true);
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

  const addPreset = (e?: React.MouseEvent) => {
    e?.stopPropagation();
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
    setOpen(true);
  };

  const updatePreset = (id: string, patch: Partial<ClientPublicationPreset>) => {
    saveDossier({
      publicationPresets: presets.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    });
  };

  const removePreset = (id: string) => {
    saveDossier({ publicationPresets: presets.filter((p) => p.id !== id) });
  };

  const summary = useMemo(() => {
    const links = slots.filter((s) => s.url.trim()).length;
    return `${links}/${slots.length} enlaces · ${presets.length} rutina${presets.length === 1 ? "" : "s"}`;
  }, [slots, presets.length]);

  return (
    <section className="shrink-0 rounded-xl border border-[#E6E2D8] bg-[#FAF8F3]/80 text-xs">
      <div className="flex w-full items-center gap-1.5 px-2.5 py-1.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-2 font-bold text-[#141413] cursor-pointer text-left"
          aria-expanded={open}
        >
          <Link2 className="w-3.5 h-3.5 shrink-0 text-[#5C5A55]" />
          <span className="min-w-0 flex-1 truncate text-[11px]">
            Presets
            <span className="font-semibold text-[#9A968E]"> · {summary}</span>
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 shrink-0 text-[#9A968E] transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
        {!open && !isConfigured && (
          <button
            type="button"
            onClick={ensureDefaultSlots}
            className="hidden sm:inline text-[10px] font-bold text-[#3B82F6] hover:underline shrink-0 cursor-pointer"
          >
            Enlaces
          </button>
        )}
        {!open && (
          <button
            type="button"
            onClick={(e) => addPreset(e)}
            className="hidden sm:inline-flex items-center gap-0.5 rounded-md border border-[#E6E2D8] bg-white px-1.5 py-0.5 text-[10px] font-bold shrink-0 cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Rutina
          </button>
        )}
      </div>

      {open && (
        <div className="border-t border-[#E6E2D8] px-2.5 pb-2.5 pt-1.5 max-h-[min(38vh,300px)] overflow-y-auto overscroll-y-contain space-y-2">
          <p className="text-[10px] text-[#9A968E] leading-snug">
            Plantillas del cliente: al pulsar <strong>Entrada</strong> en un día elegís rutina (si hay
            varias). Placeholders:{" "}
            <code className="font-mono">{`{{slot:publicas}}`}</code>,{" "}
            <code className="font-mono">{`{{hora}}`}</code>.
          </p>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#9A968E]">
                Enlaces
              </p>
              {slots.length === 0 ? (
                <button
                  type="button"
                  onClick={ensureDefaultSlots}
                  className="text-[10px] font-bold text-[#3B82F6] cursor-pointer"
                >
                  Cargar sugeridos
                </button>
              ) : null}
            </div>
            {slots.map((slot) => (
              <div key={slot.id} className="flex items-center gap-1">
                <span className="w-16 shrink-0 text-[10px] font-bold text-[#5C5A55] truncate">
                  {slot.label}
                </span>
                <input
                  value={slot.url}
                  onChange={(e) => updateSlot(slot.id, e.target.value)}
                  placeholder="https://…"
                  className="min-w-0 flex-1 rounded-lg border border-[#E6E2D8] bg-white px-2 py-1 font-mono text-[10px]"
                />
                <button
                  type="button"
                  title="Copiar"
                  onClick={() => copyText(slot.id, slot.url)}
                  className="rounded-md border border-[#E6E2D8] p-1 cursor-pointer shrink-0"
                >
                  {copied === slot.id ? (
                    <Check className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                </button>
              </div>
            ))}
            {slots.length > 0 && presets.length > 0 && (
              <button
                type="button"
                onClick={propagateLinks}
                className="inline-flex items-center gap-1 rounded-lg bg-[#141413] text-white px-2 py-1 text-[10px] font-bold cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Actualizar enlaces del mes
              </button>
            )}
          </div>

          <div className="space-y-1.5 border-t border-[#E6E2D8] pt-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#9A968E]">
                Rutinas por día
              </p>
              <button
                type="button"
                onClick={() => addPreset()}
                className="inline-flex items-center gap-0.5 rounded-md border border-[#E6E2D8] bg-white px-1.5 py-0.5 text-[10px] font-bold cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Agregar
              </button>
            </div>
            {presets.length === 0 && (
              <p className="text-[10px] text-[#9A968E]">Sin rutinas todavía.</p>
            )}
            {presets.map((preset) => (
              <div
                key={preset.id}
                className="rounded-lg border border-[#E6E2D8] bg-white p-2 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <input
                    value={preset.name}
                    onChange={(e) => updatePreset(preset.id, { name: e.target.value })}
                    className="min-w-0 flex-1 text-[11px] font-bold bg-transparent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => removePreset(preset.id)}
                    className="rounded-md p-0.5 text-[#EF4444] hover:bg-[#EF4444]/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-0.5">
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
                        className={`rounded px-1.5 py-px text-[9px] font-bold cursor-pointer ${
                          active ? "bg-[#141413] text-white" : "bg-[#F2EFE9] text-[#5C5A55]"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="block text-[9px] font-bold text-[#9A968E]">
                    Horario
                    <input
                      type="time"
                      value={preset.startTime}
                      onChange={(e) => updatePreset(preset.id, { startTime: e.target.value })}
                      className="mt-0.5 w-full rounded-md border border-[#E6E2D8] px-1.5 py-0.5 text-[10px]"
                    />
                  </label>
                  <label className="block text-[9px] font-bold text-[#9A968E]">
                    Tipo
                    <select
                      value={preset.contentType ?? ""}
                      onChange={(e) =>
                        updatePreset(preset.id, {
                          contentType: (e.target.value || undefined) as ContentType | undefined,
                        })
                      }
                      className="mt-0.5 w-full rounded-md border border-[#E6E2D8] px-1.5 py-0.5 text-[10px] font-bold cursor-pointer"
                    >
                      <option value="">—</option>
                      {CONTENT_TYPES.map((ct) => (
                        <option key={ct} value={ct}>
                          {ct}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <input
                  value={preset.referenceSuffix ?? ""}
                  onChange={(e) => updatePreset(preset.id, { referenceSuffix: e.target.value })}
                  placeholder="Sufijo título: Clip_…"
                  className="w-full rounded-md border border-[#E6E2D8] px-2 py-1 font-mono text-[10px]"
                />
                <input
                  value={preset.localPath ?? ""}
                  onChange={(e) => updatePreset(preset.id, { localPath: e.target.value })}
                  placeholder="Carpeta local (opcional)"
                  className="w-full rounded-md border border-[#E6E2D8] px-2 py-1 font-mono text-[10px]"
                />
                <textarea
                  rows={2}
                  value={preset.internalNotes}
                  onChange={(e) => updatePreset(preset.id, { internalNotes: e.target.value })}
                  placeholder="Instructivo interno…"
                  className="w-full rounded-md border border-[#E6E2D8] px-2 py-1 font-mono text-[10px]"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}