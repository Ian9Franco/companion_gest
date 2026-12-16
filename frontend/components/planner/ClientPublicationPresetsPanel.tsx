"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, Copy, Link2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useAppStore } from "@/lib/store";
import type {
  ClientDossier,
  ClientPublicationPreset,
  ClientPublishLinkSlot,
  ContentType,
} from "@/lib/types";
import { CONTENT_TYPES } from "@/lib/types";
import {
  ensureMinimalPublishLinkSlots,
  linkSlotKeyFromLabel,
  listMissingPresetDraftSlots,
  presetTaskPatch,
  propagateSlotUrl,
  publicationReferenceTitle,
  stripLegacyExampleLinkSlots,
} from "@/lib/publicationPresets";
import {
  clearClientPresetsDraft,
  getClientPresetsDraft,
  hasClientPresetsDraft,
  setClientPresetsDraft,
} from "@/lib/plannerDraftCache";
import { PlannerLocalDraftBar } from "./PlannerLocalDraftBar";

const WEEKDAY_LABELS = ["Do", "Lu", "Ma", "Mi", "Ju", "Vi", "Sa"];

function newId() {
  return crypto.randomUUID();
}

type PresetDraft = {
  publishLinkSlots: ClientPublishLinkSlot[];
  publicationPresets: ClientPublicationPreset[];
  plannerAutoCreateDrafts: boolean;
};

function slicePresetDraft(dossier: ClientDossier): PresetDraft {
  return {
    publishLinkSlots: ensureMinimalPublishLinkSlots(dossier.publishLinkSlots ?? []),
    publicationPresets: dossier.publicationPresets ?? [],
    plannerAutoCreateDrafts: Boolean(dossier.plannerAutoCreateDrafts),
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
  const {
    clients,
    tasks,
    patchClientDossier,
    updateTaskFields,
    selectedFlavorId,
    activeFlavor,
    addTask,
  } = useAppStore();
  const client = clients.find((c) => c.id === clientId);
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [draft, setDraft] = useState<PresetDraft>({
    publishLinkSlots: [],
    publicationPresets: [],
    plannerAutoCreateDrafts: false,
  });

  const loadDraftFromStore = useCallback(() => {
    if (!client || !selectedFlavorId) return;
    const cached = getClientPresetsDraft(selectedFlavorId, clientId);
    if (cached) {
      setDraft({
        publishLinkSlots: ensureMinimalPublishLinkSlots(
          stripLegacyExampleLinkSlots(cached.publishLinkSlots)
        ),
        publicationPresets: cached.publicationPresets,
        plannerAutoCreateDrafts: Boolean(
          cached.plannerAutoCreateDrafts ?? client.dossier.plannerAutoCreateDrafts
        ),
      });
      return;
    }
    setDraft(slicePresetDraft(client.dossier));
  }, [client, clientId, selectedFlavorId]);

  useEffect(() => {
    loadDraftFromStore();
  }, [loadDraftFromStore]);

  const persistLocal = useCallback(
    (updater: (prev: PresetDraft) => PresetDraft) => {
      if (!selectedFlavorId) return;
      setDraft((prev) => {
        const next = updater(prev);
        setClientPresetsDraft(selectedFlavorId, clientId, next);
        return next;
      });
    },
    [clientId, selectedFlavorId]
  );

  const createMissingDrafts = useCallback(
    (presetSnap: ClientPublicationPreset[], slotSnap: ClientPublishLinkSlot[]) => {
      const missing = listMissingPresetDraftSlots(
        tasks,
        clientId,
        month,
        year,
        presetSnap
      );
      for (const { day, preset } of missing) {
        const jsDay = new Date(year, month, day).getDay();
        const dayIndex = jsDay === 0 ? 6 : jsDay - 1;
        const presetFields = presetTaskPatch(preset, slotSnap, {
          year,
          month,
          day,
          dayIndex,
        });
        addTask({
          clientId,
          itemType: "publication",
          title: publicationReferenceTitle({ year, month, day }, preset),
          description: "",
          status: "borrador",
          priority: "media",
          category: activeFlavor.services[0] ?? "Gestión de Redes",
          contentType: preset.contentType ?? "Flyer",
          platforms: ["IG"],
          platformStatuses: { IG: "pendiente" },
          pubCount: 0,
          disCount: 0,
          vidCount: 0,
          progress: 0,
          notes: "",
          internalNotes: "",
          planYear: year,
          planMonth: month,
          planDay: day,
          dayIndex,
          durationDays: 1,
          startTime: "10:00",
          endTime: "11:00",
          dueDate: `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
          assigneeIds: [],
          tags: [],
          localPaths: [],
          subtasks: [],
          ...presetFields,
        });
      }
      return missing.length;
    },
    [activeFlavor.services, addTask, clientId, month, tasks, year]
  );

  const saveToServer = useCallback(() => {
    const slots = stripLegacyExampleLinkSlots(draft.publishLinkSlots);
    const normalizedSlots = ensureMinimalPublishLinkSlots(slots);
    patchClientDossier(clientId, (d) => ({
      ...d,
      publishLinkSlots: normalizedSlots,
      publicationPresets: draft.publicationPresets,
      plannerAutoCreateDrafts: draft.plannerAutoCreateDrafts,
    }));
    if (selectedFlavorId) clearClientPresetsDraft(selectedFlavorId, clientId);
    if (draft.plannerAutoCreateDrafts && draft.publicationPresets.length > 0) {
      createMissingDrafts(draft.publicationPresets, normalizedSlots);
    }
  }, [clientId, createMissingDrafts, draft, patchClientDossier, selectedFlavorId]);

  const discardLocal = useCallback(() => {
    if (selectedFlavorId) clearClientPresetsDraft(selectedFlavorId, clientId);
    loadDraftFromStore();
  }, [clientId, loadDraftFromStore, selectedFlavorId]);

  const isDirty = Boolean(selectedFlavorId && hasClientPresetsDraft(selectedFlavorId, clientId));

  if (!client) return null;

  const { publishLinkSlots: slots, publicationPresets: presets, plannerAutoCreateDrafts } =
    draft;

  const runCreateDraftsNow = () => {
    if (presets.length === 0) return;
    const slotSnap = ensureMinimalPublishLinkSlots(stripLegacyExampleLinkSlots(slots));
    const n = createMissingDrafts(presets, slotSnap);
    if (n === 0) window.alert("No hay borradores nuevos que crear para este mes.");
  };

  const copyText = (key: string, value: string) => {
    if (!value.trim()) return;
    void navigator.clipboard?.writeText(value);
    setCopied(key);
    window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 1400);
  };

  const addLinkSlot = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    persistLocal((prev) => {
      const label = "Nuevo enlace";
      const key = linkSlotKeyFromLabel(
        label,
        prev.publishLinkSlots.map((s) => s.key)
      );
      return {
        ...prev,
        publishLinkSlots: [...prev.publishLinkSlots, { id: newId(), key, label, url: "" }],
      };
    });
    setOpen(true);
  };

  const updateSlot = (id: string, patch: { label?: string; url?: string }) => {
    persistLocal((prev) => ({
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
    persistLocal((prev) => ({
      ...prev,
      publishLinkSlots: prev.publishLinkSlots.filter((s) => s.id !== id),
    }));
  };

  const propagateLinks = () => {
    if (isDirty) saveToServer();
    const batch = propagateSlotUrl(tasks, clientId, month, year, presets, slots);
    for (const row of batch) {
      updateTaskFields(row.id, { internalNotes: row.internalNotes, notes: row.notes });
    }
  };

  const addPreset = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const slotKey = slots[0]?.key ?? "enlace";
    persistLocal((prev) => ({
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
    }));
    setOpen(true);
  };

  const updatePreset = (id: string, patch: Partial<ClientPublicationPreset>) => {
    persistLocal((prev) => ({
      ...prev,
      publicationPresets: prev.publicationPresets.map((p) =>
        p.id === id ? { ...p, ...patch } : p
      ),
    }));
  };

  const togglePresetWeekday = (presetId: string, day: number) => {
    persistLocal((prev) => ({
      ...prev,
      publicationPresets: prev.publicationPresets.map((p) => {
        if (p.id !== presetId) return p;
        const active = p.weekdays.includes(day);
        const weekdays = active
          ? p.weekdays.filter((d) => d !== day)
          : [...p.weekdays, day].sort((a, b) => a - b);
        return { ...p, weekdays };
      }),
    }));
  };

  const removePreset = (id: string) => {
    persistLocal((prev) => ({
      ...prev,
      publicationPresets: prev.publicationPresets.filter((p) => p.id !== id),
    }));
  };

  const summary = useMemo(() => {
    const links = slots.filter((s) => s.url.trim()).length;
    return `${links}/${slots.length} enlaces · ${presets.length} rutina${presets.length === 1 ? "" : "s"}`;
  }, [slots, presets.length]);

  const slotPlaceholder = slots[0]
    ? `{{slot:${slots[0].key}}}`
    : "{{slot:tu_enlace}}";

  return (
    <section className="shrink-0 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)] text-[var(--text-primary)] text-xs">
      <div className="flex w-full items-center gap-1.5 px-2.5 py-1.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-2 font-bold text-[var(--text-primary)] cursor-pointer text-left"
          aria-expanded={open}
        >
          <Link2 className="w-3.5 h-3.5 shrink-0 text-[var(--text-secondary)]" />
          <span className="min-w-0 flex-1 truncate text-[11px]">
            Presets
            <span className="font-semibold text-[var(--text-muted)]"> · {summary}</span>
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 shrink-0 text-[var(--text-muted)] transition-transform ${open ? "rotate-180" : ""}`}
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
            className="hidden sm:inline-flex items-center gap-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] px-1.5 py-0.5 text-[10px] font-bold shrink-0 cursor-pointer"
          >
            <Plus className="w-3 h-3" /> Rutina
          </button>
        )}
      </div>

      {open && (
        <div className="border-t border-[var(--border-subtle)] px-2.5 pb-2.5 pt-1.5 max-h-[min(38vh,300px)] overflow-y-auto overscroll-y-contain space-y-2">
          <PlannerLocalDraftBar
            isDirty={isDirty}
            onSave={saveToServer}
            onDiscard={discardLocal}
          />
          <p className="text-[10px] text-[var(--text-muted)] leading-snug">
            Al pulsar <strong className="text-[var(--text-secondary)]">Entrada</strong> elegís rutina. En el instructivo:{" "}
            <code className="font-mono text-[var(--text-secondary)]">{slotPlaceholder}</code>,{" "}
            <code className="font-mono text-[var(--text-secondary)]">{`{{hora}}`}</code> (clave según nombre del enlace).
          </p>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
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
              <p className="text-[10px] text-[var(--text-muted)]">Sin enlaces — agregá los que uses.</p>
            )}
            {slots.map((slot) => (
              <div key={slot.id} className="flex items-start gap-1">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <input
                    value={slot.label}
                    onChange={(e) => updateSlot(slot.id, { label: e.target.value })}
                    placeholder="Nombre (ej. Reservas)"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] px-2 py-1 text-[10px] font-bold"
                  />
                  <p className="text-[9px] font-mono text-[var(--text-muted)] px-0.5">{`{{slot:${slot.key}}}`}</p>
                  <input
                    value={slot.url}
                    onChange={(e) => updateSlot(slot.id, { url: e.target.value })}
                    placeholder="https://…"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] px-2 py-1 font-mono text-[10px]"
                  />
                </div>
                <div className="flex flex-col gap-1 shrink-0 pt-0.5">
                  <button
                    type="button"
                    title="Copiar URL"
                    onClick={() => copyText(slot.id, slot.url)}
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] p-1 cursor-pointer"
                  >
                    {copied === slot.id ? (
                      <Check className="w-3 h-3 text-emerald-500" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                  <button
                    type="button"
                    title="Quitar enlace"
                    onClick={() => removeSlot(slot.id)}
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[#EF4444] cursor-pointer"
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
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--ui-action-bg)] text-[var(--ui-action-text)] px-2 py-1 text-[10px] font-bold cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Actualizar enlaces del mes
              </button>
            )}
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 space-y-2">
            <label className="flex items-start gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={plannerAutoCreateDrafts}
                onChange={(e) =>
                  persistLocal((prev) => ({
                    ...prev,
                    plannerAutoCreateDrafts: e.target.checked,
                  }))
                }
                className="mt-0.5"
              />
              <span className="text-[10px] leading-snug text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">Crear borradores al guardar</strong> — genera
                entradas en estado <em>borrador</em> para cada día del mes que coincida con una
                rutina (findes, etc.), solo donde aún no exista esa rutina.
              </span>
            </label>
            <button
              type="button"
              onClick={runCreateDraftsNow}
              disabled={presets.length === 0}
              className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)] px-2 py-1.5 text-[10px] font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              Crear borradores de este mes ahora
            </button>
          </div>

          <div className="space-y-1.5 border-t border-[var(--border-subtle)] pt-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                Rutinas por día
              </p>
              <button
                type="button"
                onClick={() => addPreset()}
                className="inline-flex items-center gap-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] px-1.5 py-0.5 text-[10px] font-bold cursor-pointer"
              >
                <Plus className="w-3 h-3" /> Agregar
              </button>
            </div>
            {presets.length === 0 && (
              <p className="text-[10px] text-[var(--text-muted)]">Sin rutinas todavía.</p>
            )}
            {presets.map((preset) => (
              <div
                key={preset.id}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <input
                    value={preset.name}
                    onChange={(e) => updatePreset(preset.id, { name: e.target.value })}
                    className="min-w-0 flex-1 text-[11px] font-bold text-[var(--text-primary)] bg-transparent focus:outline-none"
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
                          active
                            ? "bg-[var(--ui-action-bg)] text-[var(--ui-action-text)]"
                            : "bg-[var(--bg-canvas-alt)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="block text-[9px] font-bold text-[var(--text-muted)]">
                    Horario
                    <input
                      type="time"
                      value={preset.startTime}
                      onChange={(e) => updatePreset(preset.id, { startTime: e.target.value })}
                      className="mt-0.5 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] px-1.5 py-0.5 text-[10px]"
                    />
                  </label>
                  <label className="block text-[9px] font-bold text-[var(--text-muted)]">
                    Tipo
                    <select
                      value={preset.contentType ?? ""}
                      onChange={(e) =>
                        updatePreset(preset.id, {
                          contentType: (e.target.value || undefined) as ContentType | undefined,
                        })
                      }
                      className="mt-0.5 w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] px-1.5 py-0.5 text-[10px] font-bold cursor-pointer"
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
                  className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] px-2 py-1 font-mono text-[10px]"
                />
                <input
                  value={preset.localPath ?? ""}
                  onChange={(e) => updatePreset(preset.id, { localPath: e.target.value })}
                  placeholder="Carpeta local (opcional)"
                  className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] px-2 py-1 font-mono text-[10px]"
                />
                <textarea
                  rows={2}
                  value={preset.internalNotes}
                  onChange={(e) => updatePreset(preset.id, { internalNotes: e.target.value })}
                  placeholder="Instructivo interno…"
                  className="w-full rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] px-2 py-1 font-mono text-[10px]"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}