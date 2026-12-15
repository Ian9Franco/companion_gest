"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Copy, Link2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useAppStore } from "@/lib/store";
import type {
  ClientDossier,
  ClientPublicationPreset,
  ClientPublishLinkSlot,
  ContentType,
} from "@/lib/types";
import { CONTENT_TYPES } from "@/lib/types";
import { linkSlotKeyFromLabel, propagateSlotUrl } from "@/lib/publicationPresets";

const WEEKDAY_LABELS = ["Do", "Lu", "Ma", "Mi", "Ju", "Vi", "Sa"];
const SAVE_DEBOUNCE_MS = 650;

function newId() {
  return crypto.randomUUID();
}

type PresetDraft = {
  publishLinkSlots: ClientPublishLinkSlot[];
  publicationPresets: ClientPublicationPreset[];
};

function slicePresetDraft(dossier: ClientDossier): PresetDraft {
  return {
    publishLinkSlots: dossier.publishLinkSlots ?? [],
    publicationPresets: dossier.publicationPresets ?? [],
  };
}

export function ClientPublicationPresetsPanel({
  clientId,
  month,
  year,
}: {
  clientId: string;
  month: number;
  year: number;
}) {
  const { clients, tasks, patchClientDossier, updateTaskFields } = useAppStore();
  const client = clients.find((c) => c.id === clientId);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const [draft, setDraft] = useState<PresetDraft>({ publishLinkSlots: [], publicationPresets: [] });
  const draftRef = useRef(draft);
  const editingRef = useRef(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushSave = useCallback(() => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const snap = draftRef.current;
    patchClientDossier(clientId, (d) => ({
      ...d,
      publishLinkSlots: snap.publishLinkSlots,
      publicationPresets: snap.publicationPresets,
    }));
    editingRef.current = false;
  }, [clientId, patchClientDossier]);

  const scheduleSave = useCallback(() => {
    editingRef.current = true;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(flushSave, SAVE_DEBOUNCE_MS);
  }, [flushSave]);

  const applyDraft = useCallback(
    (updater: (prev: PresetDraft) => PresetDraft, options?: { immediate?: boolean }) => {
      setDraft((prev) => {
        const next = updater(prev);
        draftRef.current = next;
        return next;
      });
      if (options?.immediate) {
        queueMicrotask(() => flushSave());
      } else {
        scheduleSave();
      }
    },
    [flushSave, scheduleSave]
  );

  useEffect(() => {
    editingRef.current = false;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (!client) return;
    const next = slicePresetDraft(client.dossier);
    draftRef.current = next;
    setDraft(next);
  }, [clientId, client]);

  useEffect(() => {
    if (!client || editingRef.current || saveTimerRef.current) return;
    const next = slicePresetDraft(client.dossier);
    draftRef.current = next;
    setDraft(next);
  }, [client?.dossier, client]);

  useEffect(
    () => () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    },
    []
  );

  if (!client) return null;

  const { publishLinkSlots: slots, publicationPresets: presets } = draft;

  const copyText = (key: string, value: string) => {
    if (!value.trim()) return;
    void navigator.clipboard?.writeText(value);
    setCopied(key);
    window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 1400);
  };

  const addLinkSlot = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    applyDraft(
      (prev) => {
        const label = "Nuevo enlace";
        const key = linkSlotKeyFromLabel(
          label,
          prev.publishLinkSlots.map((s) => s.key)
        );
        return {
          ...prev,
          publishLinkSlots: [...prev.publishLinkSlots, { id: newId(), key, label, url: "" }],
        };
      },
      { immediate: true }
    );
    setOpen(true);
  };

  const updateSlot = (id: string, patch: { label?: string; url?: string }) => {
    applyDraft((prev) => ({
      ...prev,
      publishLinkSlots: prev.publishLinkSlots.map((s) => {
        if (s.id !== id) return s;
        const next = { ...s, ...patch };
        if (patch.label !== undefined) {
          const others = prev.publishLinkSlots.filter((x) => x.id !== id).map((x) => x.key);
          next.key = linkSlotKeyFromLabel(patch.label || "enlace", others);
        }
        return next;
      }),
    }));
  };

  const removeSlot = (id: string) => {
    applyDraft(
      (prev) => ({
        ...prev,
        publishLinkSlots: prev.publishLinkSlots.filter((s) => s.id !== id),
      }),
      { immediate: true }
    );
  };

  const propagateLinks = () => {
    flushSave();
    const batch = propagateSlotUrl(tasks, clientId, month, year, presets, slots);
    for (const row of batch) {
      updateTaskFields(row.id, { internalNotes: row.internalNotes, notes: row.notes });
    }
  };

  const addPreset = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const slotKey = slots[0]?.key ?? "enlace";
    applyDraft(
      (prev) => ({
        ...prev,
        publicationPresets: [
          ...prev.publicationPresets,
          {
            id: newId(),
            name: "Publicación recurrente",
            weekdays: [5],
            startTime: "19:30",
            internalNotes: `Subir con link a {{slot:${slotKey}}}\n{{hora}} hs`,
            platforms: ["IG", "IH"],
            contentType: "Video" as ContentType,
          },
        ],
      }),
      { immediate: true }
    );
    setOpen(true);
  };

  const updatePreset = (id: string, patch: Partial<ClientPublicationPreset>) => {
    applyDraft((prev) => ({
      ...prev,
      publicationPresets: prev.publicationPresets.map((p) =>
        p.id === id ? { ...p, ...patch } : p
      ),
    }));
  };

  const togglePresetWeekday = (presetId: string, day: number) => {
    applyDraft(
      (prev) => ({
        ...prev,
        publicationPresets: prev.publicationPresets.map((p) => {
          if (p.id !== presetId) return p;
          const active = p.weekdays.includes(day);
          const weekdays = active
            ? p.weekdays.filter((d) => d !== day)
            : [...p.weekdays, day].sort((a, b) => a - b);
          return { ...p, weekdays };
        }),
      }),
      { immediate: true }
    );
  };

  const removePreset = (id: string) => {
    applyDraft(
      (prev) => ({
        ...prev,
        publicationPresets: prev.publicationPresets.filter((p) => p.id !== id),
      }),
      { immediate: true }
    );
  };

  const summary = useMemo(() => {
    const links = slots.filter((s) => s.url.trim()).length;
    return `${links}/${slots.length} enlaces · ${presets.length} rutina${presets.length === 1 ? "" : "s"}`;
  }, [slots, presets.length]);

  const slotPlaceholder = slots[0]
    ? `{{slot:${slots[0].key}}}`
    : "{{slot:tu_enlace}}";

  return (
    <section
      className="shrink-0 rounded-xl border border-[#E6E2D8] bg-[#FAF8F3]/80 text-xs"
      onFocusCapture={() => {
        editingRef.current = true;
      }}
      onBlurCapture={(e) => {
        const next = e.relatedTarget as Node | null;
        if (next && e.currentTarget.contains(next)) return;
        flushSave();
      }}
    >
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
        {!open && (
          <button
            type="button"
            onClick={(e) => addLinkSlot(e)}
            className="hidden sm:inline text-[10px] font-bold text-[#3B82F6] hover:underline shrink-0 cursor-pointer"
          >
            + Enlace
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
            Al pulsar <strong>Entrada</strong> elegís rutina. En el instructivo:{" "}
            <code className="font-mono">{slotPlaceholder}</code>,{" "}
            <code className="font-mono">{`{{hora}}`}</code> (clave según nombre del enlace).
          </p>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[#9A968E]">
                Enlaces
              </p>
              <button
                type="button"
                onClick={() => addLinkSlot()}
                className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#3B82F6] cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Agregar
              </button>
            </div>
            {slots.length === 0 && (
              <p className="text-[10px] text-[#9A968E]">Sin enlaces — agregá los que uses.</p>
            )}
            {slots.map((slot) => (
              <div key={slot.id} className="flex items-start gap-1">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <input
                    value={slot.label}
                    onChange={(e) => updateSlot(slot.id, { label: e.target.value })}
                    placeholder="Nombre (ej. Públicas, Mesas VIP)"
                    className="w-full rounded-lg border border-[#E6E2D8] bg-white px-2 py-1 text-[10px] font-bold"
                  />
                  <p className="text-[9px] font-mono text-[#9A968E] px-0.5">{`{{slot:${slot.key}}}`}</p>
                  <input
                    value={slot.url}
                    onChange={(e) => updateSlot(slot.id, { url: e.target.value })}
                    placeholder="https://…"
                    className="w-full rounded-lg border border-[#E6E2D8] bg-white px-2 py-1 font-mono text-[10px]"
                  />
                </div>
                <div className="flex flex-col gap-1 shrink-0 pt-0.5">
                  <button
                    type="button"
                    title="Copiar URL"
                    onClick={() => copyText(slot.id, slot.url)}
                    className="rounded-md border border-[#E6E2D8] p-1 cursor-pointer"
                  >
                    {copied === slot.id ? (
                      <Check className="w-3 h-3 text-emerald-600" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                  <button
                    type="button"
                    title="Quitar enlace"
                    onClick={() => removeSlot(slot.id)}
                    className="rounded-md border border-[#E6E2D8] p-1 text-[#EF4444] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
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
                <div className="flex flex-wrap gap-0.5" role="group" aria-label="Días de la semana">
                  {WEEKDAY_LABELS.map((label, day) => {
                    const active = preset.weekdays.includes(day);
                    return (
                      <button
                        key={`${preset.id}-${day}`}
                        type="button"
                        aria-pressed={active}
                        onClick={() => togglePresetWeekday(preset.id, day)}
                        className={`min-w-[1.65rem] rounded px-1.5 py-1 text-[9px] font-bold cursor-pointer select-none touch-manipulation ${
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