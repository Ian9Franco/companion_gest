"use client";
import {
  AD_CONTENT_TYPES,
  ORGANIC_CONTENT_TYPES,
  computeDurationEndDate,
  formatShortEndDate,
  isAdEntry,
  patchAdPlanFields,
  switchEntryModePatch,
} from "@/lib/planner/adEntry";
import { AdPlanInspectorSection } from "./AdPlannerControls";
import { InspectorVerificationCard } from "./VerificationBadge";
import { StageSelect, StatusAttribution } from "@/components/tasks/StageSelect";
import { channelPatch, hasPublication, isPlannerEntryComplete } from "@/lib/taskWorkflow";

import { DriveLinks } from "@/components/team/DriveLinks";

import { ListboxSelect } from "@/components/ui/ListboxSelect";

import React, { useEffect, useMemo, useState } from "react";
import { openLocalPath } from "@/lib/openLocalPath";
import {
  formatPresetWeekdaySummary,
  presetTaskPatch,
  presetsForWeekday,
  publicationReferenceTitle,
  stripLegacyExampleLinkSlots,
  ensureMinimalPublishLinkSlots,
} from "@/lib/publicationPresets";
import { getClientPresetsDraft } from "@/lib/plannerDraftCache";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, ExternalLink, FolderOpen, Plus, StickyNote, Trash2, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import {
  CLIENT_PALETTES,
  CONTENT_TYPES,
  ContentType,
  PLATFORM_STATUS_META,
  PlatformPublishStatus,
  PUBLISH_PLATFORMS,
  PublishPlatform,
  TASK_STATUS_META,
  TaskItem,
  TaskStatus,
} from "@/lib/types";
import { EXPAND_PANEL_VARIANTS, MOTION_EASING, MOTION_SPRINGS } from "@/lib/motion/presets";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import type { PresencePeer } from "@/lib/supabase/useWorkspacePresence";
import { AvatarStack } from "@/components/ui/AvatarStack";
import { TakeTaskButton } from "@/components/tasks/TakeTaskButton";
import { ShareTaskToTeamChat } from "@/components/team/ShareTaskToTeamChat";
import { usePlannerTaskDraft } from "@/lib/usePlannerTaskDraft";
import { canDeleteTask } from "@/lib/taskPermissions";
import { clearTaskDraft } from "@/lib/plannerDraftCache";
import { PlannerLocalDraftBar } from "./PlannerLocalDraftBar";
import {
  parseProductionCountInput,
  patchProductionCount,
  productionCountInputValue,
} from "@/lib/productionCounts";

/**
 * Configurador completo del contenido seleccionado (columna derecha en Semana/Mes):
 * - Edición libre del día del mes (permite borrar y escribir 03 o 25 sin bloqueos)
 * - Rutas locales (1 o más) con botón de 1 clic para abrir Explorador de Windows / Finder
 */
export function UpcomingInspector({
  task,
  flavorId,
  fixedClientId,
  lockedBy,
  pickerDay,
  dayTasks = [],
  onSelectFromDay,
}: {
  task?: TaskItem;
  flavorId?: string | null;
  /** Si el planificador está filtrado a un solo cliente, se muestra fijo (sin selector). */
  fixedClientId?: string;
  lockedBy?: PresencePeer | null;
  pickerDay?: number | null;
  dayTasks?: TaskItem[];
  onSelectFromDay?: (id: string) => void;
}) {
  const {
    clients,
    members,
    currentUser,
    activeFlavor,
    tasks,
    duplicateTask,
    deleteTask,
  } = useAppStore();

  const flavorKey = flavorId ?? activeFlavor.id;
  const { draftTask, patchDraft, saveDraft, discardDraft, isDirty } = usePlannerTaskDraft(
    task,
    flavorKey
  );

  const [dayDraft, setDayDraft] = useState(
    task ? String(task.planDay).padStart(2, "0") : "01"
  );
  const [newPath, setNewPath] = useState("");
  const [pathNotice, setPathNotice] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedPresetId, setSelectedPresetId] = useState("");
  const [overriddenTaskId, setOverriddenTaskId] = useState<string | null>(null);
  const isSoftLocked = Boolean(lockedBy && task && overriddenTaskId !== task.id);

  const copyInspectorText = (key: string, value: string) => {
    if (!value.trim()) return;
    void navigator.clipboard?.writeText(value.trim());
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1500);
  };

  const extractFirstUrl = (text: string): string | null => {
    const match = text.match(/https?:\/\/[^\s]+/i);
    return match ? match[0] : null;
  };

  useEffect(() => {
    const t = setTimeout(() => {
      if (task) setDayDraft(String(task.planDay).padStart(2, "0"));
    }, 0);
    return () => clearTimeout(t);
  }, [task]);

  const clientPresetBundle = useMemo(() => {
    if (!task) return null;
    const taskClient = clients.find((c) => c.id === task.clientId);
    if (!taskClient) return null;
    const cached = flavorKey ? getClientPresetsDraft(flavorKey, task.clientId) : null;
    const slots = ensureMinimalPublishLinkSlots(
      stripLegacyExampleLinkSlots(
        cached?.publishLinkSlots ?? taskClient.dossier.publishLinkSlots ?? []
      )
    );
    const publicationPresets =
      cached?.publicationPresets ?? taskClient.dossier.publicationPresets ?? [];
    const jsWeekday = new Date(task.planYear, task.planMonth, task.planDay).getDay();
    const forThisDay = presetsForWeekday(publicationPresets, jsWeekday);
    return { slots, publicationPresets, forThisDay, jsWeekday };
  }, [task, clients, flavorKey]);

  const clientPresets = useMemo(
    () => clientPresetBundle?.publicationPresets ?? [],
    [clientPresetBundle],
  );
  const dayPresets = useMemo(
    () => clientPresetBundle?.forThisDay ?? [],
    [clientPresetBundle],
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      if (clientPresets.length === 0) {
        setSelectedPresetId("");
        return;
      }
      setSelectedPresetId((prev) => {
        if (clientPresets.some((p) => p.id === prev)) return prev;
        if (dayPresets.length > 0) return dayPresets[0].id;
        return clientPresets[0].id;
      });
    }, 0);
    return () => window.clearTimeout(t);
  }, [task?.id, clientPresets, dayPresets]);

  const totalSubtasks = tasks.reduce((acc, t) => acc + t.subtasks.length, 0);
  const doneSubtasks = tasks.reduce(
    (acc, t) => acc + t.subtasks.filter((s) => s.done).length,
    0
  );
  const projectPct =
    totalSubtasks > 0 ? Math.round((doneSubtasks / totalSubtasks) * 100) : 0;

  const pickerView =
    pickerDay != null && onSelectFromDay ? (
      <motion.aside
        key={`picker-day-${pickerDay}`}
        data-open
        variants={EXPAND_PANEL_VARIANTS}
        initial="hidden"
        animate="visible"
        exit="exit"
        className="space-y-4"
      >
        <div
          data-open
          {...edgeLightProps()}
          className="relative overflow-hidden rounded-2xl bg-white border border-[#E6E2D8] p-4 shadow-[var(--shadow-card)] space-y-3 task-detail-card ui-edge-light [--task-detail-radius:1rem]"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-editorial text-base font-bold">
              Tareas del día {String(pickerDay).padStart(2, "0")}
            </h3>
            <span className="rounded-md bg-[#F2EFE9] px-2 py-0.5 text-[10px] font-bold tabular-nums">
              {dayTasks.length}
            </span>
          </div>
          {dayTasks.length === 0 ? (
            <p className="text-xs text-[#9A968E] py-3">
              No hay tareas en este día.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
              {dayTasks.map((dt) => {
                const st = TASK_STATUS_META[dt.status];
                return (
                  <button
                    key={dt.id}
                    type="button"
                    onClick={() => onSelectFromDay(dt.id)}
                    className="w-full text-left rounded-xl border border-[#E6E2D8] hover:border-[#141413] bg-[var(--bg-canvas)] p-2.5 transition-colors cursor-pointer space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold truncate">
                        {dt.title}
                      </span>
                      <span
                        className="rounded px-1.5 py-0.5 text-[9.5px] font-bold shrink-0"
                        style={{ backgroundColor: st.bg, color: st.fg }}
                      >
                        {st.label}
                      </span>
                    </div>
                    <p className="text-[10px] text-[#5C5A55]">
                      {dt.contentType} · {dt.platforms.join(", ") || "Sin red"}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </motion.aside>
    ) : null;

  const emptyView = !task ? (
    <motion.aside
      key="inspector-empty"
      variants={EXPAND_PANEL_VARIANTS}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="rounded-2xl ui-panel border border-[#E6E2D8] p-5 text-center shadow-[var(--shadow-card)]"
    >
      <p className="text-xs font-semibold text-[#9A968E]">
        Selecciona o crea una pieza en el calendario para configurarla aquí.
      </p>
    </motion.aside>
  ) : null;

  if (pickerView) {
    return <AnimatePresence mode="wait">{pickerView}</AnimatePresence>;
  }

  if (!task) {
    return <AnimatePresence mode="wait">{emptyView}</AnimatePresence>;
  }

  const view = draftTask ?? task;
  const entryComplete = isPlannerEntryComplete(view);

  const client = clients.find((c) => c.id === view.clientId);
  const palette = client
    ? CLIENT_PALETTES[client.palette]
    : CLIENT_PALETTES.violet;
  const creator = members.find((m) => m.id === view.createdBy);
  const canDelete = canDeleteTask(view, currentUser);
  const localPaths = view.localPaths ?? [];

  const commitDayDraft = () => {
    const num = parseInt(dayDraft, 10);
    if (!Number.isNaN(num) && num >= 1 && num <= 31) {
      const jsDay = new Date(view.planYear, view.planMonth, num).getDay();
      patchDraft({
        planDay: num,
        dayIndex: jsDay === 0 ? 6 : jsDay - 1,
        dueDate: `${view.planYear}-${String(view.planMonth + 1).padStart(2, "0")}-${String(num).padStart(2, "0")}`,
      });
      setDayDraft(String(num).padStart(2, "0"));
    } else {
      setDayDraft(String(view.planDay).padStart(2, "0"));
    }
  };

  const togglePlatform = (pl: PublishPlatform) => {
    const exists = view.platforms.includes(pl);
    patchDraft(channelPatch(view,pl,exists));
  };

  const handleAddLocalPath = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPath.trim()) return;
    patchDraft({
      localPaths: [...localPaths, newPath.trim()],
    });
    setNewPath("");
  };

  const handleRemoveLocalPath = (idx: number) => {
    patchDraft({
      localPaths: localPaths.filter((_, i) => i !== idx),
    });
  };

  const handleOpenLocalPath = async (targetPath: string) => {
    setPathNotice("");
    const result = await openLocalPath(targetPath);
    if (!result.ok) setPathNotice(result.message);
  };

  const applySelectedPreset = () => {
    if (!client || !clientPresetBundle) return;
    const preset =
      clientPresets.find((p) => p.id === selectedPresetId) ?? clientPresets[0];
    if (!preset) {
      setPathNotice("Guardá al menos una rutina en Presets del cliente.");
      return;
    }
    const patch = presetTaskPatch(preset, clientPresetBundle.slots, {
      year: view.planYear,
      month: view.planMonth,
      day: view.planDay,
      dayIndex: view.dayIndex,
    });
    patchDraft({
      ...patch,
      title:
        view.title?.trim() && !view.title.endsWith("-")
          ? view.title
          : publicationReferenceTitle(
              { year: view.planYear, month: view.planMonth, day: view.planDay },
              preset
            ),
    });
    setPathNotice(`Rutina en borrador: ${preset.name} (tocá Guardar)`);
  };

  return (
    <AnimatePresence mode="wait">
      <motion.aside
        key={`inspector-${view.id}`}
        data-open
        variants={EXPAND_PANEL_VARIANTS}
        initial="hidden"
        animate="visible"
        exit="exit"
        className="relative space-y-4"
      >
      <div
        data-open
        {...edgeLightProps()}
        className="relative overflow-hidden rounded-2xl bg-white border border-[#E6E2D8] p-4 shadow-[var(--shadow-card)] space-y-3.5 task-detail-card ui-edge-light [--task-detail-radius:1rem]"
      >
        <PlannerLocalDraftBar
          isDirty={isDirty}
          onSave={() => {
            if (saveDraft()) setPathNotice("Cambios guardados.");
          }}
          onDiscard={() => {
            discardDraft();
            setDayDraft(String(task.planDay).padStart(2, "0"));
            setPathNotice("Borrador descartado.");
          }}
        />
        <div className="flex items-center justify-between gap-2">
          {fixedClientId ? (
            <span
              title="Cliente fijado por el filtro del planificador"
              className="keep-light inline-flex max-w-[190px] items-center rounded-lg border border-black/10 px-2.5 py-1 text-[11px] font-bold text-[#141413] truncate"
              style={{
                backgroundColor: client ? palette.bg : "#F2EFE9",
              }}
            >
              {client?.name ?? "Planificación interna (Agencia)"}
            </span>
          ) : (
            <ListboxSelect
              ariaLabel="Cliente de la planificación"
              value={view.clientId || ""}
              fullLabel
              className="max-w-[195px] flex-1"
              triggerStyle={{
                backgroundColor: client ? palette.bg : "#F2EFE9",
                color: "#141413",
              }}
              triggerClassName="keep-light rounded-lg border border-black/12 px-2.5 py-1 text-[11px] font-bold shadow-none"
              options={[
                { value: "", label: "Planificación interna (Agencia)" },
                ...clients
                  .filter((c) => !c.archivedAt || c.id === view.clientId)
                  .sort((a, b) => a.name.localeCompare(b.name, "es"))
                  .map((c) => ({ value: c.id, label: c.name })),
              ]}
              onChange={(nextClientId) => patchDraft({ clientId: nextClientId })}
            />
          )}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => duplicateTask(task.id)}
              title="Duplicar contenido"
              className="w-7 h-7 rounded-lg bg-[var(--bg-canvas)] hover:bg-[#C3D7F7] flex items-center justify-center cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            {canDelete && (
              <button
                type="button"
                onClick={() => {
                  clearTaskDraft(flavorKey, task.id);
                  deleteTask(task.id);
                }}
                title="Eliminar (solo creador)"
                className="w-7 h-7 rounded-lg bg-[var(--bg-canvas)] hover:bg-[#FAD4C0] text-[#7C2D12] flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {isSoftLocked && lockedBy && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ProfileAvatar
                icon={lockedBy.icon}
                color={lockedBy.color}
                avatarUrl={lockedBy.avatarUrl}
                size="xs"
              />
              <p className="text-[11px] font-bold text-amber-800 dark:text-amber-200 leading-snug">
                {lockedBy.name} está editando esta pieza
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOverriddenTaskId(task.id)}
              className="shrink-0 rounded-lg bg-amber-600 text-white px-2.5 py-1 text-[10px] font-bold hover:bg-amber-700 cursor-pointer"
            >
              Tomar edición
            </button>
          </div>
        )}

        <div className={isSoftLocked ? "pointer-events-none opacity-60 select-none space-y-3.5" : "space-y-3.5"}>

        {/* Convertir Publicación ↔ Nota interna (funciona en Semana y Mes) */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--bg-canvas)] border border-[#E6E2D8] p-1">
          <button
            type="button"
            onClick={() =>
              patchDraft({
                tags: (view.tags ?? []).filter((t) => t !== "nota_interna"),
                itemType: "publication",
              })
            }
            className={`rounded-lg py-1 text-[10.5px] font-bold cursor-pointer transition-colors ${
              !view.tags?.includes("nota_interna")
                ? "bg-[#141413] text-white"
                : "text-[#5C5A55] hover:text-[#141413]"
            }`}
          >
            Publicación (PDF)
          </button>
          <button
            type="button"
            onClick={() =>
              patchDraft({
                tags: Array.from(new Set([...(view.tags ?? []), "nota_interna"])),
                pubCount: 0,
                disCount: 0,
                vidCount: 0,
                platforms: [],
                platformStatuses: {},
              })
            }
            className={`inline-flex items-center justify-center gap-1 rounded-lg py-1 text-[10.5px] font-bold cursor-pointer transition-colors ${
              view.tags?.includes("nota_interna")
                ? "keep-light bg-[#FEF3C7] text-[#78350F] border border-[#F59E0B]/45"
                : "text-[#5C5A55] hover:text-[#141413]"
            }`}
          >
            <StickyNote className="w-3 h-3" />
            <span>Nota interna</span>
          </button>
        </div>

        {/* Título */}
        <div>
          <label className="block text-[10px] font-bold uppercase text-[#9A968E] mb-1">
            Referencia / archivo (visible en agenda)
          </label>
          <input
            type="text"
            value={view.title}
            onChange={(e) => patchDraft({ title: e.target.value })}
            className={`w-full rounded-xl bg-[var(--bg-canvas)] border border-[#E6E2D8] px-3 py-2 text-xs font-bold focus:outline-none focus:border-[#141413] ${
              entryComplete ? "line-through opacity-60" : ""
            }`}
          />
        </div>

        {/* Fecha del planificador + hora (publicación) o fecha/hora de finalización (anuncio) */}
        {isAdEntry(view) ? (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] font-bold uppercase text-[#9A968E] mb-1">
                  Día inicio
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={2}
                  value={dayDraft}
                  onChange={(e) =>
                    setDayDraft(e.target.value.replace(/[^0-9]/g, ""))
                  }
                  onBlur={commitDayDraft}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      commitDayDraft();
                      (e.target as HTMLInputElement).blur();
                    }
                  }}
                  className="w-full rounded-xl bg-[var(--bg-canvas)] border border-[#E6E2D8] px-2.5 py-1.5 text-xs font-mono font-bold tabular-nums focus:outline-none focus:border-[#141413]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-[#9A968E] mb-1">
                  Fin {view.adPlan?.endDate ? `(${formatShortEndDate(view.adPlan.endDate)})` : "(opc.)"}
                </label>
                <input
                  type="date"
                  value={view.adPlan?.endDate ?? ""}
                  onChange={(e) =>
                    patchDraft(patchAdPlanFields(view, { endDate: e.target.value }))
                  }
                  className="w-full rounded-xl bg-[var(--bg-canvas)] border border-[#E6E2D8] px-1.5 py-1.5 text-[11px] font-mono tabular-nums focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold uppercase text-[#9A968E] mb-1">
                  Hora fin
                </label>
                <input
                  type="time"
                  value={view.adPlan?.endTime ?? ""}
                  onChange={(e) =>
                    patchDraft(patchAdPlanFields(view, { endTime: e.target.value }))
                  }
                  className="w-full rounded-xl bg-[var(--bg-canvas)] border border-[#E6E2D8] px-1.5 py-1.5 text-[11px] font-mono tabular-nums focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: "continuous", label: "Continua" },
                  { id: "7d", label: "+7d" },
                  { id: "14d", label: "+14d" },
                  { id: "end_of_month", label: "Fin de mes" },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() =>
                    patchDraft(
                      patchAdPlanFields(view, {
                        endDate: computeDurationEndDate(
                          view.planYear,
                          view.planMonth,
                          view.planDay,
                          chip.id,
                        ),
                      }),
                    )
                  }
                  className="cursor-pointer rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)] hover:border-indigo-400/60 hover:text-[var(--text-primary)]"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-bold uppercase text-[#9A968E] mb-1">
                Día (01–31)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={2}
                value={dayDraft}
                onChange={(e) =>
                  setDayDraft(e.target.value.replace(/[^0-9]/g, ""))
                }
                onBlur={commitDayDraft}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    commitDayDraft();
                    (e.target as HTMLInputElement).blur();
                  }
                }}
                className="w-full rounded-xl bg-[var(--bg-canvas)] border border-[#E6E2D8] px-2.5 py-1.5 text-xs font-mono font-bold tabular-nums focus:outline-none focus:border-[#141413]"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-[#9A968E] mb-1">
                Hora de publicación
              </label>
              <input
                type="time"
                value={view.startTime}
                onChange={(e) => patchDraft({ startTime: e.target.value })}
                className="w-full rounded-xl bg-[var(--bg-canvas)] border border-[#E6E2D8] px-2 py-1.5 text-xs font-mono tabular-nums focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Selector Orgánico vs Pauta + Tipo separado */}
        {hasPublication(view) && (
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1">
            <button
              type="button"
              onClick={() => patchDraft(switchEntryModePatch(view, "organic"))}
              className={`cursor-pointer rounded-lg py-1.5 text-[11px] font-extrabold transition-colors ${
                !isAdEntry(view)
                  ? "bg-[var(--text-primary)] text-[var(--bg-surface)] shadow-sm"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              Orgánico
            </button>
            <button
              type="button"
              onClick={() => patchDraft(switchEntryModePatch(view, "ad"))}
              className={`cursor-pointer rounded-lg py-1.5 text-[11px] font-extrabold transition-colors ${
                isAdEntry(view)
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              Anuncio (Pauta)
            </button>
          </div>
        )}

        {/* Tipo + Estado */}
        <div className={hasPublication(view) ? "block" : "grid grid-cols-2 gap-2"}>
          <div>
            <label className="block text-[10px] font-bold uppercase text-[#9A968E] mb-1">
              {isAdEntry(view) ? "Tipo de anuncio" : "Tipo"}
            </label>
            <ListboxSelect
              value={
                isAdEntry(view)
                  ? AD_CONTENT_TYPES.includes(view.contentType)
                    ? view.contentType
                    : "Anuncio"
                  : view.contentType === "Anuncio"
                    ? "Otro"
                    : view.contentType
              }
              ariaLabel={isAdEntry(view) ? "Tipo de anuncio" : "Tipo de contenido orgánico"}
              fullLabel
              className="w-full"
              triggerClassName={`rounded-xl bg-[var(--bg-canvas)] border px-2.5 py-2 text-xs font-bold text-[var(--text-primary)] shadow-none ${
                isAdEntry(view) ? "border-indigo-500/40" : "border-[var(--border-subtle)]"
              }`}
              options={(isAdEntry(view) ? AD_CONTENT_TYPES : hasPublication(view) ? ORGANIC_CONTENT_TYPES : CONTENT_TYPES).map((ct) => ({
                value: ct,
                label: ct,
              }))}
              onChange={(ct) =>
                patchDraft({
                  contentType: ct as ContentType,
                })
              }
            />
          </div>
          {!hasPublication(view) && (
          <div>
            <label className="block text-[10px] font-bold uppercase text-[#9A968E] mb-1">
              Estado
            </label>
            <ListboxSelect
              value={view.status}
              ariaLabel="Estado de la tarea"
              fullLabel
              className="w-full"
              triggerClassName="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2.5 py-2 text-xs font-bold text-[var(--text-primary)] shadow-none"
              options={(Object.keys(TASK_STATUS_META) as TaskStatus[]).map((st) => ({
                value: st,
                label: TASK_STATUS_META[st].label,
              }))}
              onChange={(st) => patchDraft({ status: st as TaskStatus })}
            />
          </div>
          )}
        </div>
        {hasPublication(view) && (
          <div className="grid grid-cols-2 gap-2">
            <StageSelect stage="production" task={view} members={members} patch={patchDraft} />
            <StageSelect stage="publication" task={view} members={members} patch={patchDraft} />
          </div>
        )}
        <div className="rounded-lg bg-[var(--bg-canvas)] p-2">
          <StatusAttribution task={task} members={members} />
        </div>
        <InspectorVerificationCard
          task={view}
          actorId={currentUser?.id ?? ""}
          onPatch={patchDraft}
        />

        {/* Contadores de producción (Publicaciones / Diseños / Videos) */}
        {activeFlavor.features.productionCounters && !(view.tags ?? []).includes("nota_interna") && !isAdEntry(view) && (
          <div>
            <label className="block text-[11px] font-bold uppercase text-[var(--text-muted)] mb-1.5">
              Cantidades (PUB / DIS / VID)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { key: "pubCount", label: "PUB" },
                  { key: "disCount", label: "DIS" },
                  { key: "vidCount", label: "VID" },
                ] as const
              ).map(({ key, label }) => (
                <label
                  key={key}
                  className="flex items-center justify-between rounded-xl bg-[var(--bg-surface)] border-2 border-[var(--border-subtle)] px-3 py-2 text-[11px] font-extrabold text-[var(--text-secondary)]"
                >
                  <span>{label}</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    placeholder="—"
                    value={productionCountInputValue(view[key])}
                    onChange={(e) =>
                      patchDraft(
                        patchProductionCount(key, parseProductionCountInput(e.target.value))
                      )
                    }
                    className="w-10 bg-transparent text-right font-mono text-sm font-extrabold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                  />
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Plataformas: anuncio (pauta) vs publicación orgánica */}
        {isAdEntry(view) ? (
          <AdPlanInspectorSection
            task={view}
            campaigns={client?.dossier?.activeCampaigns}
            adAccountId={client?.dossier?.integrations?.adAccountId}
            businessId={client?.dossier?.integrations?.businessId}
            patchDraft={patchDraft}
          />
        ) : (
        <div className="space-y-2">
          <label className="block text-[11px] font-bold uppercase text-[var(--text-muted)]">
            Dónde se sube
          </label>
          <div className="flex flex-wrap gap-1.5">
            {PUBLISH_PLATFORMS.map((pl) => {
              const active = view.platforms.includes(pl.id);
              return (
                <motion.button
                  key={pl.id}
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  transition={MOTION_SPRINGS.snappy}
                  onClick={() => togglePlatform(pl.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold border-2 transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--text-primary)] text-[var(--bg-surface)] border-[var(--text-primary)]"
                      : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  {pl.id}
                </motion.button>
              );
            })}
          </div>

          {view.platforms.length > 0 && (
            <div className="space-y-1 pt-0.5">
              <p className="text-[10.5px] font-semibold text-[var(--text-muted)]">
                Estado por red (clic para cambiar):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {view.platforms.map((plId) => {
                  const current: PlatformPublishStatus =
                    view.platformStatuses?.[plId] ?? "pendiente";
                  const meta = PLATFORM_STATUS_META[current];
                  const nextStatus: PlatformPublishStatus =
                    current === "pendiente"
                      ? "programado"
                      : current === "programado"
                        ? "publicado"
                        : "pendiente";
                  return (
                    <button
                      key={plId}
                      type="button"
                      onClick={() => patchDraft(channelPatch(view,plId))}
                      style={{
                        backgroundColor: meta.bg,
                        color: meta.fg,
                        borderColor: meta.border,
                      }}
                      title={`${plId}: ${meta.label} — clic para pasar a ${PLATFORM_STATUS_META[nextStatus].label}`}
                      className="keep-light rounded-lg border-2 px-2.5 py-1 text-[11px] font-extrabold cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] transition-transform active:scale-95"
                    >
                      {plId} · {meta.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        )}

        <DriveLinks key={view.id} value={view.driveRefs} disabled={isSoftLocked} onChange={(driveRefs) => patchDraft({driveRefs})} />

        {/* Rutas locales (1 o más) para abrir Explorador/Finder en 1 clic */}
        <div>
          <label className="block text-[10px] font-bold uppercase text-[#9A968E] mb-1">
            Rutas de carpetas / archivos locales
          </label>
          <form onSubmit={handleAddLocalPath} className="flex gap-1.5">
            <input
              type="text"
              value={newPath}
              onChange={(e) => setNewPath(e.target.value)}
              placeholder="Ej. D:\Clientes\StudioNomada\Reels"
              className="flex-1 rounded-xl bg-[var(--bg-canvas)] border border-[#E6E2D8] px-2.5 py-1.5 text-[11px] font-mono focus:outline-none focus:border-[#141413]"
            />
            <button
              type="submit"
              className="w-8 h-8 rounded-xl bg-[#141413] text-white flex items-center justify-center cursor-pointer shrink-0"
              title="Agregar ruta"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </form>

          {localPaths.length > 0 && (
            <div className="mt-2 space-y-1.5">
              {localPaths.map((p, i) => (
                <div
                  key={`${p}-${i}`}
                  className="flex items-center justify-between gap-1.5 rounded-xl bg-[var(--bg-canvas)] border border-[#E6E2D8] px-2.5 py-1.5"
                >
                  <button
                    type="button"
                    onClick={() => handleOpenLocalPath(p)}
                    title="Abrir en Explorador / Finder"
                    className="flex-1 min-w-0 text-left inline-flex items-center gap-1.5 text-[11px] font-mono text-[#3B82F6] hover:underline truncate cursor-pointer"
                  >
                    <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{p}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => copyInspectorText(`path:${i}`, p)}
                    title="Copiar ruta"
                    className="text-[#9A968E] hover:text-[#141413] cursor-pointer shrink-0"
                  >
                    {copiedKey === `path:${i}` ? (
                      <Check className="w-3 h-3 text-emerald-500" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemoveLocalPath(i)}
                    className="text-[#9A968E] hover:text-[#EF4444] cursor-pointer shrink-0"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
          {pathNotice && (
            <p className="text-[10px] text-[#5C5A55] mt-1">{pathNotice}</p>
          )}
        </div>

        {/* Notas cliente */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label className="text-[10px] font-bold uppercase text-[#9A968E]">
              Nota para el cliente
            </label>
            {view.notes?.trim() && (
              <div className="flex items-center gap-2">
                {extractFirstUrl(view.notes) && (
                  <a
                    href={extractFirstUrl(view.notes)!}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#3B82F6] hover:underline"
                  >
                    <ExternalLink className="w-2.5 h-2.5" /> Abrir
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => copyInspectorText("notes", view.notes)}
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-[#5C5A55] hover:text-[#141413] cursor-pointer"
                >
                  {copiedKey === "notes" ? (
                    <>
                      <Check className="w-2.5 h-2.5 text-emerald-500" /> Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-2.5 h-2.5" /> Copiar
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
          <textarea
            rows={2}
            value={view.notes}
            onChange={(e) => patchDraft({ notes: e.target.value })}
            placeholder="Copy, promo o detalle visible en informe..."
            className="w-full rounded-xl bg-[var(--bg-canvas)] border border-[#E6E2D8] p-2.5 text-xs focus:outline-none focus:border-[#141413]"
          />
        </div>

        {/* Instructivo / Revisión (Nota interna) */}
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
            <label className="text-[10px] font-bold uppercase text-[#9A968E]">
              Instructivo / Revisión (Nota interna)
            </label>
            {clientPresets.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 max-w-full justify-end">
                <select
                  value={selectedPresetId}
                  onChange={(e) => setSelectedPresetId(e.target.value)}
                  className="max-w-[min(11rem,42vw)] rounded-lg border border-[#E6E2D8] px-1.5 py-0.5 text-[10px] font-bold cursor-pointer truncate"
                  aria-label="Rutina guardada"
                >
                  {clientPresets.map((p) => {
                    const forToday = p.weekdays.includes(
                      clientPresetBundle?.jsWeekday ?? -1
                    );
                    const days = formatPresetWeekdaySummary(p.weekdays);
                    return (
                      <option key={p.id} value={p.id}>
                        {forToday ? `★ ${p.name}` : `${p.name} (${days})`}
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  onClick={applySelectedPreset}
                  className="rounded-lg border border-[#E6E2D8] px-2 py-0.5 text-[10px] font-bold hover:border-[#141413] cursor-pointer shrink-0"
                >
                  Aplicar rutina
                </button>
              </div>
            )}
            {view.internalNotes?.trim() && (
              <div className="flex items-center gap-2">
                {extractFirstUrl(view.internalNotes) && (
                  <a
                    href={extractFirstUrl(view.internalNotes)!}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 text-[10px] font-bold text-[#3B82F6] hover:underline"
                  >
                    <ExternalLink className="w-2.5 h-2.5" /> Abrir
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => copyInspectorText("internalNotes", view.internalNotes)}
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-[#5C5A55] hover:text-[#141413] cursor-pointer"
                >
                  {copiedKey === "internalNotes" ? (
                    <>
                      <Check className="w-2.5 h-2.5 text-emerald-500" /> Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-2.5 h-2.5" /> Copiar
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
          <textarea
            rows={2}
            value={view.internalNotes}
            onChange={(e) => patchDraft({ internalNotes: e.target.value })}
            placeholder="Indicaciones internas, correcciones o links de trabajo..."
            className="w-full rounded-xl bg-[#FCE694]/30 border border-[#EED06B] p-2.5 text-xs focus:outline-none focus:border-[#141413]"
          />
        </div>

        <div className="pt-2 border-t border-[#E6E2D8]">
          <ShareTaskToTeamChat task={view} className="w-full" />
        </div>

        {/* Responsable */}
        <div className="pt-2 border-t border-[#E6E2D8] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[10px] font-bold uppercase text-[#9A968E] shrink-0">
              Responsable
            </span>
            {view.assigneeIds.length > 0 ? (
              <AvatarStack
                members={members.filter((m) => view.assigneeIds.includes(m.id))}
                size="xs"
              />
            ) : (
              <span className="text-[11px] font-semibold text-[#9A968E]">Sin asignar</span>
            )}
          </div>
          <TakeTaskButton taskId={view.id} assigneeIds={view.assigneeIds} />
        </div>

        {/* Creador inmutable */}
        <div className="pt-2 border-t border-[#E6E2D8] flex items-center justify-between text-xs">
          <span className="text-[#9A968E] font-semibold">Creado por</span>
          <span className="inline-flex items-center gap-1.5 font-bold">
            {creator && (
              <ProfileAvatar
                icon={creator.icon}
                color={creator.color}
                avatarUrl={creator.avatarUrl}
                size="xs"
              />
            )}
            <span>{creator?.name ?? "Equipo"}</span>
          </span>
        </div>

        {/* Progreso manual 0–100% en tramos de 10% */}
        <div className="pt-2 border-t border-[#E6E2D8] space-y-1.5">
          <div className="flex items-center justify-between text-[10px] font-bold uppercase text-[#9A968E]">
            <span>Progreso</span>
            <span className="tabular-nums text-[var(--text-primary)]">
              {view.progress ?? 0}%
            </span>
          </div>
          <div className="grid grid-cols-10 gap-1" role="group" aria-label="Progreso de la tarea">
            {[10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((step) => {
              const current = view.progress ?? 0;
              const filled = current >= step;
              return (
                <button
                  key={step}
                  type="button"
                  title={`Marcar ${step}%${current === step ? " (clic de nuevo para 0%)" : ""}`}
                  aria-label={`Progreso ${step}%`}
                  aria-pressed={filled}
                  onClick={() =>
                    patchDraft({ progress: current === step ? 0 : step })
                  }
                  className={`h-2.5 cursor-pointer rounded-sm transition-colors ${
                    filled
                      ? "bg-[var(--ui-accent-ink)]"
                      : "bg-[var(--border-subtle)] hover:bg-[var(--border-strong)]"
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Subtareas */}
        {view.subtasks.length > 0 && (
          <div className="pt-2 border-t border-[#E6E2D8] space-y-1.5">
            <p className="text-[10px] font-bold uppercase text-[#9A968E]">
              Subtareas
            </p>
            {view.subtasks.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() =>
                  patchDraft({
                    subtasks: view.subtasks.map((s) =>
                      s.id === sub.id ? { ...s, done: !s.done } : s
                    ),
                  })
                }
                className="w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left bg-[var(--bg-canvas)] cursor-pointer"
              >
                <span
                  className={`text-xs font-medium ${
                    sub.done ? "line-through opacity-60" : ""
                  }`}
                >
                  {sub.title}
                </span>
                <span
                  className={`w-4 h-4 rounded-full flex items-center justify-center border shrink-0 ${
                    sub.done
                      ? "bg-[#3B82F6] border-[#3B82F6] text-white"
                      : "border-[#CFC9BC] bg-white"
                  }`}
                >
                  {sub.done && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                </span>
              </button>
            ))}
          </div>
        )}
        </div>
      </div>

      {/* Estado del Espacio */}
      <div className="rounded-2xl bg-white border border-[#E6E2D8] p-4 text-center shadow-[var(--shadow-card)]">
        <p className="text-xs font-bold">Estado del Espacio</p>
        <div className="mt-1 text-2xl font-extrabold tabular-nums">
          <span className="text-[#3B82F6]">{doneSubtasks}</span>
          <span className="text-[#CFC9BC]">/{totalSubtasks}</span>
        </div>
        <div className="mt-3 h-2 w-full rounded-full bg-[var(--bg-canvas-alt)] overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${projectPct}%` }}
            transition={{ duration: 0.55, ease: MOTION_EASING.editorial }}
            className="h-full rounded-full bg-[#3B82F6]"
          />
        </div>
      </div>
      </motion.aside>
    </AnimatePresence>
  );
}
