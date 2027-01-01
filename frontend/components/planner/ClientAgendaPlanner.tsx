"use client";
import {
  isAdEntry,
  patchAdPlatformStatus,
  summarizeAdPlan,
  type AdPlatform,
} from "@/lib/planner/adEntry";
import {
  buildClientCampaignManagerHref,
  computeBoostSuggestion,
  evaluateAdEndDateAlert,
} from "@/lib/planner/phase3Signals";
import type { OrganicMediaItem } from "@/lib/meta/organicMediaGraph";
import { AgendaAdPlatformSlots } from "./AdPlannerControls";
import { PromoteToAdModal } from "./PromoteToAdModal";
import { AgendaVerificationBadge } from "./VerificationBadge";
import { StageSelect } from "@/components/tasks/StageSelect";
import {
  channelPatch,
  isPlannerEntryComplete,
  plannerEntryRowClass,
  plannerEntryRowTone,
  publicationOf,
} from "@/lib/taskWorkflow";

import { SlidingGroup } from "@/components/ui/SlidingGroup";

import { sparkleOnCompletion } from "@/lib/seasonalEvents";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { buildMetaAdAccountCampaignsUrl } from "@/lib/meta/adsManagerUrl";
import { ArrowLeftRight, Check, Copy, ExternalLink, FolderOpen, GripVertical, Megaphone, Plus, Sparkles, StickyNote, Trash2 } from "lucide-react";
import { useAppStore } from "@/lib/store";
import {
  CLIENT_PALETTES,
  PLATFORM_STATUS_META,
  PlatformPublishStatus,
  PUBLISH_PLATFORMS,
  PublishPlatform,
  TASK_STATUS_META,
  TaskItem,
  TaskStatus,
  ClientPublicationPreset,
} from "@/lib/types";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import type { PresencePeer } from "@/lib/supabase/useWorkspacePresence";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import type { SimpleDate } from "./PlannerView";
import {
  filterPlannerMonthTasks,
  filterPlannerScopedTasks,
  type PlannerTaskScopeInput,
} from "@/lib/plannerTaskScope";
import { looksLikeLocalPath, openLocalPath } from "@/lib/openLocalPath";
import { canDeleteTask } from "@/lib/taskPermissions";
import {
  ensureMinimalPublishLinkSlots,
  presetTaskPatch,
  presetsForWeekday,
  publicationReferenceTitle,
  stripLegacyExampleLinkSlots,
} from "@/lib/publicationPresets";
import {
  getClientPresetsDraft,
  getTaskDraftPatch,
  mergeTaskWithDraft,
  setTaskDraftPatch,
} from "@/lib/plannerDraftCache";
import {
  PublicationPresetPickerModal,
  type PresetPickerMode,
} from "./PublicationPresetPickerModal";
import {
  allProductionCountsEmpty,
  displayProductionCount,
} from "@/lib/productionCounts";

interface ClientAgendaPlannerProps {
  clientId: string;
  month: number;
  year: number;
  today: SimpleDate | null;
  focusTodayTick: number;
  linkedId?:string;
  plannerScope: PlannerTaskScopeInput;
  selectedId: string;
  onSelectTask: (id: string) => void;
  taskEditors?: Record<string, PresencePeer>;
}

type AgendaFilter = "all" | "with_tasks" | "drafts" | "pending" | "organic" | "ads" | "ads_pending";

const WEEKDAY_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

/** Solo desplaza la lista de agenda; evita scrollIntoView en main y que se pierda el encabezado. */
function scrollAgendaTargetIntoView(target: HTMLElement | null) {
  if (!target) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const behavior: ScrollBehavior = reduced ? "instant" : "smooth";
  const scroller = document.getElementById("planner-agenda-scroll");
  if (!scroller?.contains(target)) {
    target.scrollIntoView({ behavior, block: "nearest" });
    return;
  }
  const headerH =
    scroller.querySelector<HTMLElement>(".agenda-columns")?.offsetHeight ?? 0;
  const scrollerRect = scroller.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const offset =
    targetRect.top - scrollerRect.top + scroller.scrollTop - headerH - 10;
  const centered =
    offset - scroller.clientHeight / 2 + targetRect.height / 2 + headerH / 2;
  scroller.scrollTo({
    top: Math.max(0, centered),
    behavior,
  });
}

/** Ranuras fijas de redes en agenda (misma columna aunque la entrada no use esa red). */
const AGENDA_PLATFORM_SLOT_IDS: PublishPlatform[] = ["IG", "IH", "FB", "TT", "LI", "YT", "EM", "X"];
const AGENDA_PLATFORM_SLOT_WIDTH = "1.3125rem";

/** Grid de columnas: solo por ancho del contenedor @container/agenda (no md: viewport). */
function agendaLayoutGridClass(showClientCol: boolean, showCounters: boolean): string {
  const base = "agenda-layout-grid";
  if (showClientCol) {
    return showCounters
      ? `${base} agenda-grid--wc-wcnt`
      : `${base} agenda-grid--wc-ncnt`;
  }
  return showCounters ? `${base} agenda-grid--nc-wcnt` : `${base} agenda-grid--nc-ncnt`;
}

function platformSlotActive(task: TaskItem, id: PublishPlatform): boolean {
  return Boolean(task.platformStatuses?.[id]) || task.platforms.includes(id);
}

function AgendaPlatformSlots({
  task,
  onCycle,
  className = "agenda-networks w-[14.25rem] max-w-[14.25rem] shrink-0 items-center gap-0.5 justify-start box-border overflow-hidden",
}: {
  task: TaskItem;
  onCycle: (task: TaskItem, platform: PublishPlatform) => void;
  className?: string;
}) {
  return (
    <div className={className}>
      {AGENDA_PLATFORM_SLOT_IDS.map((id) => {
        const active = platformSlotActive(task, id);
        const label = PUBLISH_PLATFORMS.find((p) => p.id === id)?.label ?? id;
        if (!active) {
          return (
            <button
              key={id}
              type="button"
              title={`${label}: sin usar (clic para marcar A realizar)`}
              onClick={(e) => {
                e.stopPropagation();
                onCycle(task, id);
              }}
              style={{ width: AGENDA_PLATFORM_SLOT_WIDTH }}
              className="box-border shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)]/80 py-0.5 text-[10px] font-extrabold leading-none text-[var(--text-muted)] opacity-45 hover:opacity-80 hover:border-[var(--border-strong)] cursor-pointer transition-[opacity,border-color]"
            >
              {id}
            </button>
          );
        }
        const st: PlatformPublishStatus = task.platformStatuses?.[id] ?? "pendiente";
        const meta = PLATFORM_STATUS_META[st];
        return (
          <button
            key={id}
            type="button"
            title={`${label}: ${meta.label} (clic para rotar; tras Publicado vuelve a sin usar)`}
            onClick={(e) => {
              e.stopPropagation();
              onCycle(task, id);
            }}
            style={{
              backgroundColor: meta.bg,
              color: meta.fg,
              borderColor: meta.border,
              width: AGENDA_PLATFORM_SLOT_WIDTH,
            }}
            className="keep-light box-border shrink-0 rounded-md border-2 py-0.5 text-[10px] font-extrabold leading-none cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] transition-transform active:scale-95"
          >
            {id}
          </button>
        );
      })}
    </div>
  );
}

function AgendaPlatformSlotHeaders() {
  return (
    <div className="agenda-platform-slot-headers w-[14.25rem] max-w-[14.25rem] shrink-0 items-center gap-0.5 justify-start text-[10px] font-extrabold text-[var(--text-secondary)]">
      {AGENDA_PLATFORM_SLOT_IDS.map((id) => (
        <span
          key={id}
          className="shrink-0 text-center tabular-nums"
          style={{ width: AGENDA_PLATFORM_SLOT_WIDTH }}
        >
          {id}
        </span>
      ))}
    </div>
  );
}

/**
 * Agenda Visual compacta por cliente:
 * - Todos los días del mes (01..31) en formato compacto para encontrar rápido
 * - Filtro rápido: Todos | Con contenido | Borradores | Pendientes
 * - Al pulsar "+ Agregar", crea la tarea en estado "Borrador" con color distinto
 */
export function ClientAgendaPlanner({
  clientId,
  month,
  year,
  today,
  focusTodayTick,
  linkedId,
  plannerScope,
  selectedId,
  onSelectTask,
  taskEditors,
}: ClientAgendaPlannerProps) {
  const {
    clients,
    members,
    currentUser,
    activeFlavor,
    selectedFlavorId,
    tasks: storeTasks,
    duplicateTask,
    deleteTask,
    addTask,
    moveTaskToDayOfMonth,
  } = useAppStore();

  const showAgendaCounters = activeFlavor.features.productionCounters;
  const showClientCol = !clientId;
  const agendaLayoutGrid = agendaLayoutGridClass(showClientCol, showAgendaCounters);

  const [plannerDraftTick, setPlannerDraftTick] = useState(0);
  const [enteringIds, setEnteringIds] = useState<Record<string, true>>({});
  const markEntering = (taskId: string) => {
    setEnteringIds((prev) => ({ ...prev, [taskId]: true }));
    window.setTimeout(() => {
      setEnteringIds((prev) => {
        const next = { ...prev };
        delete next[taskId];
        return next;
      });
    }, 340);
  };
  const [deletingIds, setDeletingIds] = useState<Record<string, true>>({});
  const handleDeleteWithSwipe = (taskId: string) => {
    if (deletingIds[taskId]) return;
    setDeletingIds((prev) => ({ ...prev, [taskId]: true }));
    window.setTimeout(() => {
      deleteTask(taskId);
      setDeletingIds((prev) => {
        const next = { ...prev };
        delete next[taskId];
        return next;
      });
    }, 220);
  };

  useEffect(() => {
    const onDraft = () => setPlannerDraftTick((n) => n + 1);
    window.addEventListener("companion-planner-draft", onDraft);
    return () => window.removeEventListener("companion-planner-draft", onDraft);
  }, []);

  const patchPlannerTaskDraft = (taskId: string, patch: Partial<TaskItem>) => {
    if (!selectedFlavorId) return;
    setTaskDraftPatch(selectedFlavorId, taskId, patch);
    onSelectTask(taskId);
  };

  const tasks = useMemo(() => {
    const filtered = filterPlannerMonthTasks(
      filterPlannerScopedTasks(storeTasks, plannerScope),
      month,
      year
    );
    void plannerDraftTick;
    if (!selectedFlavorId) return filtered;
    return filtered.map((t) =>
      mergeTaskWithDraft(t, getTaskDraftPatch(selectedFlavorId, t.id))
    );
  }, [storeTasks, plannerScope, month, year, selectedFlavorId, plannerDraftTick]);

  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [overDay, setOverDay] = useState<number | null>(null);
  const [copiedNoteId, setCopiedNoteId] = useState<string | null>(null);

  const copyNoteText = (id: string, text: string) => {
    if (!text) return;
    void navigator.clipboard?.writeText(text);
    setCopiedNoteId(id);
    window.setTimeout(() => setCopiedNoteId((c) => (c === id ? null : c)), 1500);
  };
  const [editingTitleId, setEditingTitleId] = useState<string | null>(null);
  const [titleDraft, setTitleDraft] = useState("");

  const commitTitleDraft = (taskId: string) => {
    const next = titleDraft.trim();
    patchPlannerTaskDraft(taskId, { title: next });
    setEditingTitleId(null);
    setTitleDraft("");
  };

  const [agendaFilter, setAgendaFilter] = useState<AgendaFilter>("all");
  const [promoteTask, setPromoteTask] = useState<TaskItem | null>(null);
  const [cachedOrganicPosts, setCachedOrganicPosts] = useState<OrganicMediaItem[]>([]);
  const [presetPicker, setPresetPicker] = useState<{
    day: number;
    mode: PresetPickerMode;
  } | null>(null);

  const tasksByDay = useMemo(() => {
    const map = new Map<number, TaskItem[]>();
    for (const t of tasks) {
      const list = map.get(t.planDay) ?? [];
      list.push(t);
      map.set(t.planDay, list);
    }
    return map;
  }, [tasks]);

  const isGlobalAgenda = !clientId;
  const AGENDA_DAYS_INITIAL = 12;
  const AGENDA_DAYS_STEP = 10;
  const targetAgendaDay =
    (linkedId && !focusTodayTick
      ? tasks.find((t) => t.id === linkedId)?.planDay
      : today && today.year === year && today.month === month
        ? today.day
        : undefined) ?? 0;
  const defaultVisibleDays = Math.max(AGENDA_DAYS_INITIAL, targetAgendaDay + 2);
  const agendaDaysKey = `${isGlobalAgenda}|${month}|${year}|${agendaFilter}|${focusTodayTick}|${linkedId ?? ""}|${defaultVisibleDays}`;
  const [daysBatch, setDaysBatch] = useState({ key: agendaDaysKey, count: defaultVisibleDays });
  const visibleDaysCount =
    daysBatch.key === agendaDaysKey ? daysBatch.count : defaultVisibleDays;
  const setVisibleDaysCount = (updater: (prev: number) => number) => {
    setDaysBatch((prev) => {
      const base = prev.key === agendaDaysKey ? prev.count : defaultVisibleDays;
      return { key: agendaDaysKey, count: updater(base) };
    });
  };
  const daysSentinelRef = React.useRef<HTMLDivElement | null>(null);

  // Posiciona automáticamente la vista en el día actual al entrar o al tocar "Hoy"
  useEffect(() => {
    const current = today && today.year === year && today.month === month;
    const timer = window.setTimeout(() => {
      const target = linkedId && !focusTodayTick
        ? document.getElementById("agenda-piece-"+linkedId)
        : current ? document.getElementById("agenda-day-"+today.day) : null;
      scrollAgendaTargetIntoView(target);
    }, 80);
    return () => window.clearTimeout(timer);
  }, [today, year, month, focusTodayTick, linkedId]);

  // Auto-scroll suave en la columna de agenda (o main) al arrastrar cerca de los bordes
  const handleContainerDragOver = (e: React.DragEvent) => {
    if (!draggedId) return;
    const scroller =
      document.getElementById("planner-agenda-scroll") ??
      document.getElementById("main-scroll-container");
    if (!scroller) return;
    const rect = scroller.getBoundingClientRect();
    const edge = 90;
    if (e.clientY - rect.top < edge) {
      scroller.scrollBy({ top: -18, behavior: "auto" });
    } else if (rect.bottom - e.clientY < edge) {
      scroller.scrollBy({ top: 18, behavior: "auto" });
    }
  };

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const days = useMemo(
    () => Array.from({ length: daysInMonth }, (_, i) => i + 1),
    [daysInMonth]
  );

  const renderedDays = useMemo(
    () => (isGlobalAgenda ? days.slice(0, visibleDaysCount) : days),
    [isGlobalAgenda, days, visibleDaysCount]
  );
  const hasMoreDays = isGlobalAgenda && renderedDays.length < days.length;

  useEffect(() => {
    if (!hasMoreDays) return;
    const sentinel = daysSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    const root = document.getElementById("planner-agenda-scroll");
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisibleDaysCount((prev) => Math.min(days.length, prev + AGENDA_DAYS_STEP));
        }
      },
      { root: root ?? undefined, rootMargin: "320px" }
    );
    io.observe(sentinel);
    return () => io.disconnect();
  }, [hasMoreDays, days.length]);

  const cyclePlatformStatus = (task: TaskItem, platform: PublishPlatform) => {
    const active = platformSlotActive(task, platform);
    if (!active) {
      patchPlannerTaskDraft(task.id, channelPatch(task, platform));
      return;
    }
    const st = task.platformStatuses?.[platform] ?? "pendiente";
    if (st === "publicado") {
      patchPlannerTaskDraft(task.id, channelPatch(task, platform, true));
      return;
    }
    patchPlannerTaskDraft(task.id, channelPatch(task, platform));
  };

  const cycleAdPlatformStatus = (task: TaskItem, platform: AdPlatform, remove = false) => {
    patchPlannerTaskDraft(task.id, patchAdPlatformStatus(task, platform, remove));
  };

  const clientDossier = clients.find((c) => c.id === clientId)?.dossier;
  const cachedPresets =
    clientId && selectedFlavorId ? getClientPresetsDraft(selectedFlavorId, clientId) : null;
  const effectiveSlots = ensureMinimalPublishLinkSlots(
    stripLegacyExampleLinkSlots(
      cachedPresets?.publishLinkSlots ?? clientDossier?.publishLinkSlots ?? []
    )
  );
  const effectivePresets =
    cachedPresets?.publicationPresets ?? clientDossier?.publicationPresets;

  const dayPresetsFor = (day: number) =>
    presetsForWeekday(effectivePresets, new Date(year, month, day).getDay());

  const beginAddWithPresets = (day: number, mode: PresetPickerMode) => {
    const options = dayPresetsFor(day);
    if (options.length > 1) {
      setPresetPicker({ day, mode });
      return;
    }
    if (mode === "draft") {
      createDraftOnDay(day, options[0] ?? null);
    } else {
      createInternalNoteOnDay(day, options[0] ?? null);
    }
  };

  const createDraftOnDay = (day: number, preset: ClientPublicationPreset | null) => {
    const jsDay = new Date(year, month, day).getDay();
    const dayIndex = jsDay === 0 ? 6 : jsDay - 1;
    const slots = effectiveSlots;
    const presetFields = preset
      ? presetTaskPatch(preset, slots, { year, month, day, dayIndex })
      : {};
    const taskId = addTask({
      clientId,
      itemType: "publication",
      title: publicationReferenceTitle({ year, month, day }, preset),
      description: "",
      status: "borrador",
      priority: "media",
      category: activeFlavor.services[0] ?? "Gestión de Redes",
      contentType: "Otro",
      platforms: [],
      platformStatuses: {},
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
    markEntering(taskId);
    onSelectTask(taskId);
    setPresetPicker(null);
  };

  /** Crea una nota interna (instructivo/fix) que NO entra en el PDF y se puede tildar para tachar */
  const createInternalNoteOnDay = (day: number, preset: ClientPublicationPreset | null) => {
    const jsDay = new Date(year, month, day).getDay();
    const dayIndex = jsDay === 0 ? 6 : jsDay - 1;
    const presetFields = preset
      ? presetTaskPatch(preset, effectiveSlots, {
          year,
          month,
          day,
          dayIndex,
        })
      : {};
    const internalTitle = presetFields.internalNotes
      ? presetFields.internalNotes.split("\n")[0].slice(0, 64)
      : "Instructivo / fix interno...";
    const taskId = addTask({
      clientId,
      itemType: "publication",
      title: internalTitle,
      description: "",
      status: "planificada",
      priority: "media",
      category: "Nota interna",
      contentType: "Otro",
      pubCount: 0,
      disCount: 0,
      vidCount: 0,
      progress: 0,
      notes: presetFields.notes ?? "",
      internalNotes: presetFields.internalNotes ?? "",
      planYear: year,
      planMonth: month,
      planDay: day,
      dayIndex,
      durationDays: 1,
      endTime: "10:30",
      dueDate: `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
      assigneeIds: [],
      localPaths: [],
      subtasks: [],
      ...presetFields,
      platforms: [],
      platformStatuses: {},
      tags: Array.from(new Set(["nota_interna", ...(presetFields.tags ?? [])])),
      startTime: presetFields.startTime ?? "10:00",
    });
    markEntering(taskId);
    onSelectTask(taskId);
    setPresetPicker(null);
  };

  const openFirstLocalPath = async (task: TaskItem, e: React.MouseEvent) => {
    e.stopPropagation();
    const path = task.localPaths?.[0]?.trim() || task.title.trim();
    if (!path) return;
    const result = await openLocalPath(path);
    if (!result.ok) {
      window.alert(result.message);
    }
  };

  const pickerPresets = presetPicker ? dayPresetsFor(presetPicker.day) : [];

  useEffect(() => {
    if (!clientId) {
      return;
    }
    let cancelled = false;
    fetch(`/api/clients/${encodeURIComponent(clientId)}/instagram-organic`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; posts?: OrganicMediaItem[] } | null) => {
        if (!cancelled && data?.ok && Array.isArray(data.posts)) {
          setCachedOrganicPosts(data.posts);
        }
      })
      .catch(() => {
        /* silencioso: solo habilita sugerencia de alto rendimiento */
      });
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  const effectiveOrganicPosts = clientId ? cachedOrganicPosts : [];
  const todayIso = today
    ? `${today.year}-${String(today.month + 1).padStart(2, "0")}-${String(today.day).padStart(2, "0")}`
    : undefined;

  const clientHasMeta = Boolean(
    clientId &&
      clientDossier?.activeCampaigns?.some((c) => c.channel === "Meta Ads" && !c.metaAbsent),
  );

  const promotedBySourceId = useMemo(() => {
    const map = new Map<string, TaskItem[]>();
    for (const t of storeTasks) {
      const src = t.adPlan?.sourceTaskId;
      if (!src) continue;
      const list = map.get(src) ?? [];
      list.push(t);
      map.set(src, list);
    }
    return map;
  }, [storeTasks]);

  const taskById = useMemo(() => {
    const map = new Map<string, TaskItem>();
    for (const t of storeTasks) map.set(t.id, t);
    return map;
  }, [storeTasks]);

  const promoteClientObj = promoteTask
    ? clients.find((c) => c.id === promoteTask.clientId)
    : undefined;

  return (
    <div className="flex min-w-0 flex-col gap-2.5 lg:h-full lg:min-h-0" onDragOver={handleContainerDragOver}>
      <PromoteToAdModal
        sourceTask={promoteTask}
        campaigns={promoteClientObj?.dossier?.activeCampaigns}
        adAccountId={promoteClientObj?.dossier?.integrations?.adAccountId}
        businessId={promoteClientObj?.dossier?.integrations?.businessId}
        flavorId={selectedFlavorId}
        clientName={promoteClientObj?.name}
        createdBy={currentUser?.id ?? ""}
        onClose={() => setPromoteTask(null)}
        onConfirm={(payload) => {
          const newId = addTask(payload);
          if (newId) onSelectTask(newId);
        }}
      />
      <PublicationPresetPickerModal
        open={presetPicker != null}
        day={presetPicker?.day ?? 1}
        month={month}
        year={year}
        mode={presetPicker?.mode ?? "draft"}
        presets={pickerPresets}
        slots={effectiveSlots}
        onClose={() => setPresetPicker(null)}
        onPick={(preset) => {
          if (!presetPicker) return;
          if (presetPicker.mode === "draft") {
            createDraftOnDay(presetPicker.day, preset);
          } else {
            createInternalNoteOnDay(presetPicker.day, preset);
          }
        }}
      />
      {/* Barra compacta de filtro rápido */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 bg-white border border-[#E6E2D8] rounded-xl px-3 py-1.5">
        <SlidingGroup className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: "all", label: "Todos los días (01–31)" },
              { id: "with_tasks", label: "Solo con contenido" },
              { id: "organic", label: "Orgánico" },
              { id: "ads", label: "Pauta" },
              { id: "ads_pending", label: "A cargar" },
              { id: "drafts", label: "Estado: borrador" },
              { id: "pending", label: "Pendientes" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setAgendaFilter(f.id)}
              aria-pressed={agendaFilter === f.id}
              className="ui-option rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer"
            >
              {f.label}
            </button>
          ))}
        </SlidingGroup>
        <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold text-[#5C5A55]">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#EF4444]" /> A realizar
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#F97316]" /> Programado
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#22C55E]" /> Publicado
          </span>
          <span className="hidden md:inline text-[#9A968E] font-medium">
            · Clic en cada red para cambiar estado (A realizar → Programado → Publicado)
          </span>
          {clientId && clientHasMeta && (() => {
            const metaAccountUrl = buildMetaAdAccountCampaignsUrl(
              clientDossier?.integrations?.adAccountId,
            );
            return (
              <span className="inline-flex items-center gap-1">
                <Link
                  href={buildClientCampaignManagerHref(clientId)}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20"
                  title="Ir al Dossier del cliente (Marketing & Ads)"
                >
                  <FolderOpen className="w-2.5 h-2.5" />
                  <span>Dossier</span>
                </Link>
                {metaAccountUrl && (
                  <a
                    href={metaAccountUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-indigo-700"
                    title="Abrir Administrador de anuncios de Meta en nueva pestaña"
                  >
                    <Megaphone className="w-2.5 h-2.5" />
                    <span>Meta Ads</span>
                    <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                )}
              </span>
            );
          })()}
        </div>
      </div>

      {/* Lista compacta de días (scroll en columna del planificador vía #planner-agenda-scroll del padre) */}
      <div
        id="planner-agenda-scroll"
        key={agendaFilter}
        className="scope-results @container/agenda min-w-0 overflow-auto rounded-2xl bg-white border border-[#E6E2D8] shadow-[var(--shadow-card)] lg:min-h-0 lg:flex-1"
      >
        <div className="agenda-sheet min-w-0">
        {/* Renglón base fijo para identificar cada columna */}
        <div className="agenda-columns sticky top-0 z-30 rounded-t-2xl px-3 py-2 bg-[var(--bg-surface)] border-b border-[var(--border-subtle)] text-[9.5px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
          <span className="agenda-date-col">Fecha</span>
          <div className={`min-w-0 px-[13px] ${agendaLayoutGrid}`}>
            <span aria-hidden className="w-5" />
            {showClientCol && <span className="truncate">Cliente</span>}
            <span className="truncate">Contenido / Título</span>
            <AgendaPlatformSlotHeaders />
            {showAgendaCounters && (
              <span className="text-center text-[10px] tracking-tight">P·D·V</span>
            )}
            <span className="text-center truncate">Tipo</span>
            <span className="text-center">Producción</span>
            <span className="text-center">Publicación</span>
            <span className="text-center">Resp.</span>
            <span className="text-center">···</span>
          </div>
          <span className="text-right">Día</span>
        </div>
        <div className="divide-y divide-[var(--border-subtle)]">
        {renderedDays.map((day, index) => {
          const jsDay = new Date(year, month, day).getDay();
          const weekday = WEEKDAY_SHORT[jsDay];
          const allDayTasks = tasksByDay.get(day) ?? [];

          const visibleTasks = allDayTasks.filter((t) => {
            if (agendaFilter === "drafts") return t.status === "borrador";
            if (agendaFilter === "organic") return !isAdEntry(t) && !t.tags?.includes("nota_interna");
            if (agendaFilter === "ads") return isAdEntry(t);
            if (agendaFilter === "ads_pending") {
              return isAdEntry(t) && t.status !== "descartada" && publicationOf(t) === "pendiente";
            }
            if (agendaFilter === "pending")
              return t.tags?.includes("nota_interna")
                ? t.status !== "completada" && t.status !== "descartada"
                : t.status !== "descartada" && !["publicada","cancelada"].includes(publicationOf(t));
            return true;
          });

          if (agendaFilter !== "all" && visibleTasks.length === 0) {
            return null;
          }

          const isOver = overDay === day;
          const isToday = Boolean(
            today && today.year === year && today.month === month && today.day === day
          );

          return (
            <motion.div
              key={day}
              id={`agenda-day-${day}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, delay: Math.min(index, 8) * 0.014, ease: [0.22, 1, 0.36, 1] }}
              onDragOver={(e) => {
                e.preventDefault();
                setOverDay(day);
              }}
              onDragLeave={() => setOverDay(null)}
              onDrop={(e) => {
                e.preventDefault();
                if (draggedId) moveTaskToDayOfMonth(draggedId, day);
                setDraggedId(null);
                setOverDay(null);
              }}
              className={`agenda-day-row px-3 py-1.5 items-start gap-x-2.5 gap-y-1.5 transition-colors ${
                isOver
                  ? "bg-[var(--ui-accent-hover)]"
                  : isToday
                  ? "bg-[var(--ui-accent-soft)] ring-1 ring-inset ring-[var(--ui-accent-border)]"
                  : "hover:bg-[var(--bg-canvas)]/50"
              }`}
            >
              {/* Col 1: Badge del día (inline a la izquierda; hoy usa accent del flavor sin pill redundante) */}
              <div className="agenda-date-col sticky left-0 z-[5] pt-0.5">
                <span
                  title={isToday ? "Hoy" : undefined}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums w-[76px] justify-center shrink-0 ${
                    isToday
                      ? "ui-accent shadow-2xs"
                      : "bg-[var(--bg-canvas-alt)] text-[var(--text-primary)]"
                  }`}
                >
                  <span className={`uppercase text-[9.5px] ${isToday ? "opacity-85" : "text-[var(--text-secondary)]"}`}>
                    {weekday}
                  </span>
                  <span className="font-mono">
                    {String(day).padStart(2, "0")}/
                    {String(month + 1).padStart(2, "0")}
                  </span>
                </span>
              </div>

              {/* Col 2: Tareas inline en desktop (en mobile bajan a ancho completo) */}
              {visibleTasks.length === 0 ? (
                <div className="pt-1 text-[11px] text-[var(--text-muted)]">—</div>
              ) : (
                <div className="col-span-3 md:col-span-1 order-3 md:order-2 space-y-1 min-w-0">
                  {visibleTasks.map((task) => {
                    const statusMeta = TASK_STATUS_META[task.status];
                    const creator = members.find(
                      (m) => m.id === task.createdBy
                    );
                    const canDelete = canDeleteTask(task, currentUser);
                    const isDraft = task.status === "borrador";
                    const isInternalNote = task.tags?.includes("nota_interna");
                    const entryComplete = isPlannerEntryComplete(task);
                    const rowToneClass = plannerEntryRowClass(plannerEntryRowTone(task));

                    const isSelected = task.id === selectedId;

                    if (isInternalNote) {
                      return (
                        <div
                          key={task.id}
                          id={"agenda-piece-"+task.id}
                          data-open={isSelected}
                          draggable
                          onDragStart={() => setDraggedId(task.id)}
                          onDragEnd={() => {
                            setDraggedId(null);
                            setOverDay(null);
                          }}
                          onClick={() => onSelectTask(task.id)}
                          {...(isSelected ? edgeLightProps() : {})}
                          style={
                            deletingIds[task.id]
                              ? {
                                  ...(isSelected ? edgeLightProps().style : undefined),
                                  transform: "translateX(-36px)",
                                  opacity: 0,
                                  transition: "transform 220ms cubic-bezier(0.23,1,0.32,1), opacity 200ms ease-out",
                                  pointerEvents: "none",
                                }
                              : isSelected
                                ? edgeLightProps().style
                                : undefined
                          }
                          className={`relative rounded-xl [--task-detail-radius:0.75rem] px-2.5 py-2 flex flex-wrap items-center gap-2 border border-[#D97706]/35 border-l-[3px] border-l-[#D97706] max-w-full transition-colors hover:border-[#D97706]/65 task-detail-card ${
                            enteringIds[task.id] ? "agenda-enter-from-left " : ""
                          }${
                            rowToneClass || "bg-[var(--bg-canvas)]"
                          } ${isSelected ? "ui-edge-light" : ""}`}
                        >
                          <span className="cursor-grab active:cursor-grabbing text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                            <GripVertical className="w-3.5 h-3.5" />
                          </span>

                          <span
                            title="Nota interna · No se incluye en el informe PDF"
                            className="keep-light inline-flex items-center gap-1 rounded-md bg-[#FEF3C7] text-[#78350F] border border-[#F59E0B]/45 px-2 py-0.5 text-[9.5px] font-extrabold uppercase tracking-wider shrink-0"
                          >
                            <StickyNote className="w-2.5 h-2.5" />
                            Nota interna
                          </span>

                          <input
                            type="text"
                            value={task.title}
                            onChange={(e) =>
                              patchPlannerTaskDraft(task.id, { title: e.target.value })
                            }
                            placeholder="Instructivo / fix interno..."
                            className={`min-w-[140px] flex-1 bg-transparent text-xs font-bold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:bg-[var(--bg-surface)] rounded-md px-2 py-1 transition-colors ${
                              entryComplete ? "planner-entry-strike" : ""
                            }`}
                          />

                          <select
                            value={task.status}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              const status = e.target.value as TaskStatus;
                              patchPlannerTaskDraft(task.id, { status });
                              sparkleOnCompletion(e.currentTarget, status);
                            }}
                            style={{
                              backgroundColor: statusMeta.bg,
                              color: statusMeta.fg,
                            }}
                            className="keep-light rounded-md px-2 py-1 text-[10px] font-extrabold border border-black/10 focus:outline-none cursor-pointer shrink-0"
                          >
                            <option value="planificada">Pendiente</option>
                            <option value="en_progreso">En curso</option>
                            <option value="completada">Listo</option>
                            <option value="descartada">Descartada</option>
                          </select>

                          {creator && (
                            <span
                              title={`Creado por ${creator.name}`}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-primary)] shrink-0"
                            >
                              <ProfileAvatar
                                icon={creator.icon}
                                color={creator.color}
                                avatarUrl={creator.avatarUrl}
                                size="xs"
                              />
                              <span className="hidden md:inline">{creator.name}</span>
                            </span>
                          )}

                          <div className="flex items-center gap-1 ml-auto shrink-0">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                patchPlannerTaskDraft(task.id, {
                                  tags: (task.tags ?? []).filter((t) => t !== "nota_interna"),
                                  itemType: "publication",
                                });
                              }}
                              title="Convertir a publicación del planificador (PDF)"
                              className="inline-flex items-center gap-1 h-7 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--text-primary)] px-2.5 text-[10.5px] font-bold text-[var(--text-primary)] transition-colors cursor-pointer"
                            >
                              <ArrowLeftRight className="w-3 h-3" />
                              <span className="hidden md:inline">A publicación</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                duplicateTask(task.id);
                              }}
                              title="Duplicar nota interna"
                              className="w-7 h-7 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--text-primary)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteWithSwipe(task.id);
                                }}
                                title="Eliminar nota interna"
                                className="w-7 h-7 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-[#EF4444]/15 hover:border-[#EF4444]/45 text-[#EF4444] flex items-center justify-center transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    }

                    const isAd = isAdEntry(task);
                    const adSummary = isAd ? summarizeAdPlan(task) : "";
                    const allCountsZero = !isAd && allProductionCountsEmpty(task);
                    const rowTone = plannerEntryRowTone(task);
                    const assignee =
                      members.find((m) => m.id === task.assigneeIds?.[0]) ?? creator;
                    const hasAnyNotes = Boolean(
                      task.notes?.trim() || task.internalNotes?.trim()
                    );
                    const clientObj = task.clientId
                      ? clients.find((c) => c.id === task.clientId)
                      : undefined;

                    return (
                      <div
                        key={task.id}
                        id={"agenda-piece-"+task.id}
                        data-open={isSelected}
                        draggable
                        onDragStart={() => setDraggedId(task.id)}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setOverDay(null);
                        }}
                        onClick={() => onSelectTask(task.id)}
                        {...(isSelected ? edgeLightProps() : {})}
                        style={
                          deletingIds[task.id]
                            ? {
                                ...(isSelected ? edgeLightProps().style : undefined),
                                transform: "translateX(-36px)",
                                opacity: 0,
                                transition: "transform 220ms cubic-bezier(0.23,1,0.32,1), opacity 200ms ease-out",
                                pointerEvents: "none",
                              }
                            : isSelected
                              ? edgeLightProps().style
                              : undefined
                        }
                        title={
                          allCountsZero
                            ? "Atención: Publicaciones, Diseños y Videos están todos en 0"
                            : isAd && adSummary
                              ? `Pauta: ${adSummary}`
                              : undefined
                        }
                        className={`agenda-entry group relative rounded-xl [--task-detail-radius:0.75rem] px-3 py-2 flex flex-wrap items-center gap-2.5 max-md:gap-2 border max-w-full transition-colors cursor-pointer task-detail-card ${
                          enteringIds[task.id] ? "agenda-enter-from-left " : ""
                        }${agendaLayoutGrid} ${
                          isSelected
                            ? "ring-1 ring-[var(--accent-primary)]/40 z-[1]"
                            : "hover:border-[var(--border-strong)]"
                        } ${
                          rowTone === "success" || rowTone === "cancelled"
                            ? rowToneClass
                            : allCountsZero
                              ? isDraft
                                ? "border-dashed border-[#EF4444]/65 bg-[#EF4444]/10"
                                : "border-[#EF4444]/55 bg-[#EF4444]/10"
                              : isAd
                                ? "border-indigo-500/35 border-l-[3px] border-l-indigo-500 bg-indigo-500/[0.045]"
                                : isDraft
                                  ? "border-dashed border-[#0EA5E9] bg-[var(--ui-accent-soft)]"
                                  : rowToneClass || "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                        }`}
                      >
                        {/* Drag handle */}
                        <span
                          className="cursor-grab active:cursor-grabbing text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                          title="Arrastrar a otro día"
                        >
                          <GripVertical className="w-3.5 h-3.5" />
                        </span>

                        {/* Cliente (solo en vista "Todos los clientes") */}
                        {showClientCol && (
                          <span
                            title={
                              clientObj
                                ? `Cliente: ${clientObj.name}`
                                : "Tarea interna de la agencia"
                            }
                            className="keep-light max-md:order-1 rounded-md px-2 py-0.5 text-[10px] font-bold shrink-0 max-w-full truncate"
                            style={{
                              backgroundColor: clientObj
                                ? CLIENT_PALETTES[clientObj.palette ?? "amber"].bg
                                : "#F2EFE9",
                              color: "#141413",
                            }}
                          >
                            {clientObj?.name ?? "Interna"}
                          </span>
                        )}

                        {/* Título: clic para editar inline; el inspector sigue siendo edición precisa */}
                        <div className="agenda-title max-md:basis-full min-w-0 overflow-hidden flex items-center gap-2">
                          {editingTitleId === task.id ? (
                            <input
                              type="text"
                              autoFocus
                              value={titleDraft}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => setTitleDraft(e.target.value)}
                              onBlur={() => commitTitleDraft(task.id)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  commitTitleDraft(task.id);
                                }
                                if (e.key === "Escape") {
                                  e.stopPropagation();
                                  setEditingTitleId(null);
                                  setTitleDraft("");
                                }
                              }}
                              placeholder="Título de la pieza"
                              className={`text-[12.5px] min-w-0 flex-1 font-bold rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--text-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--accent-primary)] ${entryComplete ? "planner-entry-strike" : ""}`}
                            />
                          ) : (
                            <button
                              type="button"
                              title="Clic para seleccionar · Doble clic para editar el título"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectTask(task.id);
                              }}
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                onSelectTask(task.id);
                                setEditingTitleId(task.id);
                                setTitleDraft(task.title ?? "");
                              }}
                              className={`text-left text-[12.5px] min-w-0 flex-1 font-bold truncate cursor-text hover:underline decoration-dotted underline-offset-2 ${
                                task.title?.trim()
                                  ? "text-[var(--text-primary)]"
                                  : "text-[var(--text-muted)] italic"
                              } ${entryComplete ? "planner-entry-strike" : ""}`}
                            >
                              {task.title?.trim() || "Sin título (clic para editar)"}
                            </button>
                          )}
                          {(task.localPaths?.[0] || looksLikeLocalPath(task.title)) && (
                            <button
                              type="button"
                              title="Abrir carpeta en el Explorador"
                              onClick={(e) => void openFirstLocalPath(task, e)}
                              className="inline-flex items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--text-secondary)] hover:border-[var(--text-primary)] cursor-pointer shrink-0"
                            >
                              <FolderOpen className="w-3 h-3" />
                            </button>
                          )}
                          {taskEditors?.[task.id] && (
                            <span
                              title={`${taskEditors[task.id].name} está editando esta pieza ahora`}
                              className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300 shrink-0"
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                              <span className="hidden sm:inline">
                                {taskEditors[task.id].name}
                              </span>
                            </span>
                          )}
                          <AgendaVerificationBadge
                            task={task}
                            actorId={currentUser?.id ?? ""}
                            onPatch={(patch) => patchPlannerTaskDraft(task.id, patch)}
                          />
                          {isAd && task.adPlan?.sourceTaskId && taskById.has(task.adPlan.sourceTaskId) && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectTask(task.adPlan!.sourceTaskId!);
                              }}
                              title={`Ver publicación original: ${taskById.get(task.adPlan.sourceTaskId)?.title || "Sin título"}`}
                              className="hidden sm:inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                            >
                              <ArrowLeftRight className="w-2.5 h-2.5 shrink-0" />
                              <span>Desde post</span>
                            </button>
                          )}
                          {!isAd && !task.tags?.includes("nota_interna") && (() => {
                            const linkedAds = promotedBySourceId.get(task.id) ?? [];
                            if (linkedAds.length > 0) {
                              const firstAd = linkedAds[0]!;
                              const campLabel = firstAd.adPlan?.campaignName
                                ? `${firstAd.adPlan.campaignName}${firstAd.adPlan.adSetName ? ` › ${firstAd.adPlan.adSetName}` : ""}`
                                : firstAd.title || "Anuncio";
                              return (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectTask(firstAd.id);
                                  }}
                                  title={`Ver entrada de pauta: ${campLabel}`}
                                  className="hidden sm:inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold border border-indigo-500/30 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20 cursor-pointer shrink-0 max-w-[11rem] truncate"
                                >
                                  <Megaphone className="w-2.5 h-2.5 shrink-0" />
                                  <span className="truncate">
                                    Pautado{linkedAds.length > 1 ? ` (${linkedAds.length})` : ""}
                                  </span>
                                </button>
                              );
                            }
                            const hasMeta = Boolean(
                              clientObj?.dossier?.activeCampaigns?.some(
                                (c) => c.channel === "Meta Ads" && !c.metaAbsent,
                              ),
                            );
                            if (!hasMeta) return null;
                            const boost = computeBoostSuggestion(task, effectiveOrganicPosts);
                            return (
                              <span className="inline-flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPromoteTask(task);
                                  }}
                                  title={
                                    boost
                                      ? `Supera ${boost.ratio.toFixed(1)}× la mediana de engagement (${boost.engagement} vs ${boost.medianEngagement}). Clic para pautar.`
                                      : "Crear entrada de anuncio en Meta Ads vinculada a esta publicación"
                                  }
                                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold border cursor-pointer shrink-0 transition-opacity ${
                                    boost
                                      ? "border-amber-500/45 bg-amber-500/15 text-amber-800 dark:text-amber-200 opacity-100"
                                      : `border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20 ${
                                          isSelected
                                            ? "opacity-100"
                                            : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
                                        }`
                                  }`}
                                >
                                  {boost ? (
                                    <Sparkles className="w-2.5 h-2.5 shrink-0" />
                                  ) : (
                                    <Megaphone className="w-2.5 h-2.5 shrink-0" />
                                  )}
                                  <span>{boost ? boost.label : "Pautar"}</span>
                                </button>
                                {boost && task.clientId && (
                                  <Link
                                    href={buildClientCampaignManagerHref(task.clientId)}
                                    onClick={(e) => e.stopPropagation()}
                                    title="Ir al Dossier (Marketing & Ads) de este cliente"
                                    className="hidden sm:inline-flex items-center justify-center rounded border border-amber-500/35 bg-amber-500/10 px-1 py-0.5 text-[10px] font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-500/20"
                                  >
                                    <FolderOpen className="w-2.5 h-2.5" />
                                  </Link>
                                )}
                              </span>
                            );
                          })()}
                          {isAd && (() => {
                            const endAlert = evaluateAdEndDateAlert(
                              task,
                              clientObj?.dossier?.activeCampaigns,
                              todayIso,
                            );
                            if (!endAlert) return null;
                            const isHot = endAlert.kind === "expired_still_active";
                            return task.clientId ? (
                              <Link
                                href={buildClientCampaignManagerHref(
                                  task.clientId,
                                  task.adPlan?.campaignName
                                    ? { entityName: task.adPlan.campaignName, entityLevel: "campaña" }
                                    : undefined,
                                )}
                                onClick={(e) => e.stopPropagation()}
                                title={`${endAlert.detail} — clic para abrir el Dossier del cliente`}
                                className={`hidden sm:inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold border shrink-0 ${
                                  isHot
                                    ? "border-rose-500/45 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                    : "border-amber-500/40 bg-amber-500/12 text-amber-800 dark:text-amber-200"
                                }`}
                              >
                                <span>{endAlert.label}</span>
                                <FolderOpen className="w-2.5 h-2.5 shrink-0" />
                              </Link>
                            ) : (
                              <span
                                title={endAlert.detail}
                                className={`hidden sm:inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold border shrink-0 ${
                                  isHot
                                    ? "border-rose-500/45 bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                    : "border-amber-500/40 bg-amber-500/12 text-amber-800 dark:text-amber-200"
                                }`}
                              >
                                <span>{endAlert.label}</span>
                              </span>
                            );
                          })()}
                          {isAd && adSummary && (
                            <span
                              title={adSummary}
                              className="hidden sm:inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 min-w-0 max-w-[45%] truncate shrink-0"
                            >
                              <Megaphone className="w-2.5 h-2.5 shrink-0" />
                              <span className="truncate">{adSummary}</span>
                            </span>
                          )}
                          {hasAnyNotes && (() => {
                            const notePreview =
                              task.internalNotes?.trim() || task.notes?.trim() || "";
                            const fullCopy = [
                              task.notes?.trim(),
                              task.internalNotes?.trim(),
                            ]
                              .filter(Boolean)
                              .join("\n");
                            const isCopied = copiedNoteId === task.id;
                            return (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  copyNoteText(task.id, fullCopy);
                                }}
                                title={`Clic para copiar: ${fullCopy}`}
                                className="hidden sm:inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] min-w-0 max-w-[45%] truncate cursor-pointer transition-colors"
                              >
                                {isCopied ? (
                                  <Check className="w-2.5 h-2.5 text-emerald-500 shrink-0" />
                                ) : (
                                  <StickyNote className="w-2.5 h-2.5 shrink-0" />
                                )}
                                <span className="truncate">
                                  {isCopied ? "Copiado" : notePreview}
                                </span>
                              </button>
                            );
                          })()}
                        </div>

                        {isAd ? (
                          <AgendaAdPlatformSlots task={task} onCycle={cycleAdPlatformStatus} />
                        ) : (
                          <AgendaPlatformSlots task={task} onCycle={cyclePlatformStatus} />
                        )}

                        <div className="agenda-fields max-md:flex max-md:flex-wrap max-md:w-full max-md:items-center max-md:gap-1.5 md:contents md:overflow-visible">
                          {showAgendaCounters && (
                            isAd ? (
                              <span
                                title={adSummary ? `Pauta: ${adSummary}` : "Anuncio de pauta (sin presupuesto cargado)"}
                                className="hidden md:inline-flex w-[4.5rem] shrink-0 justify-center items-center gap-0.5 rounded-md px-1 py-1 font-mono text-[10px] font-extrabold border border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 truncate relative z-[1]"
                              >
                                {task.adPlan?.budget?.trim() || "Pauta"}
                              </span>
                            ) : (
                              <span
                                title={`Publicaciones: ${displayProductionCount(task.pubCount)} · Diseños: ${displayProductionCount(task.disCount)} · Videos: ${displayProductionCount(task.vidCount)} (editor a la derecha)`}
                                className={`hidden md:inline-flex w-[4.5rem] shrink-0 justify-center items-center gap-0.5 rounded-md px-1 py-1 font-mono text-[10px] font-extrabold border-2 relative z-[1] ${
                                  allCountsZero
                                    ? "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300"
                                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                                }`}
                              >
                                <span>P{displayProductionCount(task.pubCount)}</span>
                                <span>D{displayProductionCount(task.disCount)}</span>
                                <span>V{displayProductionCount(task.vidCount)}</span>
                              </span>
                            )
                          )}

                          <span
                            className={`hidden md:inline-flex min-w-[4rem] max-w-[5rem] shrink-0 justify-center items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold truncate ${
                              isAd
                                ? "bg-indigo-500/12 border-indigo-500/35 text-indigo-700 dark:text-indigo-300"
                                : "bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)]"
                            }`}
                          >
                            {isAd && <Megaphone className="w-2.5 h-2.5 shrink-0" />}
                            <span className="truncate">{task.contentType}</span>
                          </span>

                          <StageSelect
                            compact
                            compactCellClass="agenda-stage-cell agenda-stage-cell--production"
                            task={task}
                            members={members}
                            stage="production"
                            patch={(patch) => patchPlannerTaskDraft(task.id, patch)}
                          />
                          <StageSelect
                            compact
                            compactCellClass="agenda-stage-cell agenda-stage-cell--publication"
                            task={task}
                            members={members}
                            stage="publication"
                            patch={(patch) => patchPlannerTaskDraft(task.id, patch)}
                          />

                          <span
                            title={assignee ? `Responsable: ${assignee.name}` : "Sin responsable"}
                            className="inline-flex w-7 shrink-0 items-center justify-center"
                          >
                            {assignee ? (
                              <ProfileAvatar
                                icon={assignee.icon}
                                color={assignee.color}
                                avatarUrl={assignee.avatarUrl}
                                size="xs"
                              />
                            ) : (
                              <span className="w-6 h-6 rounded-full border border-dashed border-[var(--border-subtle)]" />
                            )}
                          </span>

                          <div
                            className={`flex w-[4rem] shrink-0 items-center justify-end gap-0.5 transition-opacity ${
                              isSelected
                                ? "opacity-100"
                                : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                duplicateTask(task.id);
                              }}
                              title="Duplicar"
                              className="w-6 h-6 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            {canDelete && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteWithSwipe(task.id);
                                }}
                                title="Eliminar (solo creador)"
                                className="w-6 h-6 rounded-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:bg-rose-500/15 hover:border-rose-500/40 text-rose-500 flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        {isAd ? (
                          <AgendaAdPlatformSlots
                            task={task}
                            onCycle={cycleAdPlatformStatus}
                            className="agenda-mobile-networks flex-wrap items-center gap-1 max-md:basis-full max-md:max-w-full"
                          />
                        ) : (
                          <AgendaPlatformSlots
                            task={task}
                            onCycle={cyclePlatformStatus}
                            className="agenda-mobile-networks flex-wrap items-center gap-0.5 max-md:basis-full max-md:max-w-full"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Col 3: Acciones del día (Nota interna + Entrada) alineadas a la derecha */}
              <div className="col-start-3 order-2 md:order-3 flex items-center justify-end gap-1 pt-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => beginAddWithPresets(day, "internal_note")}
                  title="Agregar nota interna / instructivo / fix (no sale en PDF)"
                  className="inline-flex items-center gap-1 rounded-md hover:bg-[#FEF3C7] text-[var(--text-secondary)] hover:text-[#92400E] size-9 md:size-[30px] justify-center font-bold transition-colors cursor-pointer"
                >
                  <StickyNote className="w-3 h-3" />
                  <span className="sr-only">Nota interna</span>
                </button>
                <button
                  type="button"
                  onClick={() => beginAddWithPresets(day, "draft")}
                  title={
                    dayPresetsFor(day).length > 1
                      ? "Nueva entrada: elegir preset o vacía"
                      : "Nueva entrada en este día (estado borrador)"
                  }
                  className="inline-flex items-center gap-1 rounded-md hover:bg-[#E0F2FE] text-[var(--text-secondary)] hover:text-[#0369A1] size-9 md:size-[30px] justify-center font-bold transition-colors cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span className="sr-only">Entrada</span>
                </button>
              </div>
            </motion.div>
          );
        })}
        {hasMoreDays && (
          <div ref={daysSentinelRef} className="flex justify-center py-3">
            <button
              type="button"
              onClick={() =>
                setVisibleDaysCount((prev) => Math.min(days.length, prev + AGENDA_DAYS_STEP))
              }
              className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-1.5 text-xs font-bold text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              Cargar más días ({days.length - renderedDays.length} restantes)
            </button>
          </div>
        )}
        </div>
        </div>
      </div>
    </div>
  );
}
