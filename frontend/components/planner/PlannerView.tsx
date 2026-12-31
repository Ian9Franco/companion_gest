"use client";
import { useViewedClients } from "@/lib/useViewedClients";

import { SlidingGroup } from "@/components/ui/SlidingGroup";
import { ListboxSelect } from "@/components/ui/ListboxSelect";

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarCheck2,
  CalendarDays,
  Columns3,
  List,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileDown,
  PanelRightClose,
  PanelRightOpen,
  Search,
  SlidersHorizontal,
  Undo2,
  UserPlus,
  X,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import { CLIENT_PALETTES } from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { RevealStack } from "@/components/motion/RevealStack";
import { usePersistView } from "@/lib/viewCache";
import { ClientAgendaPlanner } from "./ClientAgendaPlanner";
import { ClientPublicationPresetsPanel } from "./ClientPublicationPresetsPanel";
import { WeekGrid } from "./WeekGrid";
import { MonthGrid } from "./MonthGrid";
import { UpcomingInspector } from "./UpcomingInspector";
import { MonthlyReportModal } from "./MonthlyReportModal";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import { useWorkspacePresence, type PresencePeer } from "@/lib/supabase/useWorkspacePresence";
import { parseTaskAssigneeScope, TASK_ASSIGNEE_QUERY } from "@/lib/taskAssignees";
import {
  filterPlannerMonthTasks,
  filterPlannerScopedTasks,
  type PlannerTaskScopeInput,
} from "@/lib/plannerTaskScope";
import { useAnchoredFloatingPanel } from "@/lib/useAnchoredFloatingPanel";
import { usePlannerDraftAutoSave } from "@/lib/usePlannerDraftAutoSave";

type PlannerMode = "agenda" | "week" | "month";

const PLANNER_MOBILE_QUERY = "(max-width: 1023px)";
function subscribePlannerViewport(cb: () => void) {
  const mql = window.matchMedia(PLANNER_MOBILE_QUERY);
  mql.addEventListener("change", cb);
  return () => mql.removeEventListener("change", cb);
}
function getPlannerIsMobile() {
  return typeof window !== "undefined" && window.matchMedia(PLANNER_MOBILE_QUERY).matches;
}

export interface SimpleDate {
  year: number;
  month: number; // 0..11
  day: number; // 1..31
}

const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const YEARS = [2025, 2026, 2027];

const MODES: { id: PlannerMode; label: string; Icon: typeof List }[] = [
  { id: "agenda", label: "Agenda", Icon: List },
  { id: "week", label: "Semana", Icon: Columns3 },
  { id: "month", label: "Mes", Icon: CalendarDays },
];

/** En desktop (lg+): columnas con scroll independiente bajo el encabezado fijo; en mobile: flujo natural con scroll unificado */
const PLANNER_SPLIT =
  "flex flex-col gap-4 lg:grid lg:h-full lg:min-h-0 lg:flex-1 lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] lg:items-stretch lg:gap-5 lg:overflow-hidden";
const PLANNER_SCROLL =
  "lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-y-contain lg:pr-0.5";
const PLANNER_MAIN_COL = (fullWidth: boolean) =>
  `flex min-w-0 flex-col lg:h-full lg:min-h-0 ${
    fullWidth ? "lg:col-span-12" : "lg:col-span-8 xl:col-span-9"
  }`;
const PLANNER_SIDE_COL =
  "flex min-w-0 flex-col lg:col-span-4 lg:min-h-0 lg:max-h-full lg:flex-1 lg:overflow-y-auto lg:overscroll-y-contain xl:col-span-3";

/**
 * Planificador dedicado POR CLIENTE con selector buscable escalable,
 * calendario real posicionado en el día actual en sus 3 vistas,
 * Drag & Drop entre fechas, cambio de mes/año y generador de Informe PDF.
 */
function PlannerViewInner() {
  const {
    clients,
    tasks,
    currentUser,
    touchRecentClient,
    selectedFlavorId,
    activeFlavor,
    updateTaskFields,
    patchClientDossier,
    addTask,
    hydrated,
    canUndoTask,
    undoTaskCount,
    lastUndoTaskLabel,
    undoLastTaskAction,
  } = useAppStore();
  const [undoToast, setUndoToast] = useState<string | null>(null);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const isMobileViewport = useSyncExternalStore(
    subscribePlannerViewport,
    getPlannerIsMobile,
    () => false,
  );
  const undoToastTimerRef = useRef<number | null>(null);

  const handleUndo = React.useCallback(() => {
    const label = undoLastTaskAction();
    if (!label) return;
    setUndoToast(`Deshecho: ${label}`);
    if (undoToastTimerRef.current) window.clearTimeout(undoToastTimerRef.current);
    undoToastTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
    }, 2400);
  }, [undoLastTaskAction]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== "z") return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!canUndoTask) return;
      e.preventDefault();
      handleUndo();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (undoToastTimerRef.current) window.clearTimeout(undoToastTimerRef.current);
    };
  }, [canUndoTask, handleUndo]);
  const searchParams = useSearchParams();
  const qpClient = searchParams.get("client");
  const qpTask = searchParams.get("task");
  const linkedTask = qpTask ? tasks.find(task=>task.id===qpTask) : undefined;
  const qpYear = searchParams.get("year");
  const qpMonth = searchParams.get("month");
  const qpDay = searchParams.get("day");
  const qpAssignee = searchParams.get(TASK_ASSIGNEE_QUERY);
  const [onlyUnassigned, setOnlyUnassigned] = useState(false);
  const [onlyMine, setOnlyMine] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false);
  const [clientSearch, setClientSearch] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);
  const clientPickerTriggerRef = useRef<HTMLButtonElement>(null);
  const clientPickerPanelRef = useRef<HTMLDivElement>(null);
  const { style: clientPickerPanelStyle, sync: syncClientPickerPanel } = useAnchoredFloatingPanel({
    open: clientDropdownOpen,
    anchorRef: clientPickerTriggerRef,
    width: 288,
    gap: 6,
  });

  const [today, setToday] = useState<SimpleDate | null>(null);
  const [month, setMonth] = useState(11);
  const [year, setYear] = useState(2026);
  const [weekAnchor, setWeekAnchor] = useState<SimpleDate>({ year: 2026, month: 11, day: 13 });
  const [focusTodayTick, setFocusTodayTick] = useState(0);
  const [mode, setMode] = useState<PlannerMode>("agenda");
  const [selectedId, setSelectedId] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [pickerDay, setPickerDay] = useState<number | null>(null);
  const [agendaInspectorOpen, setAgendaInspectorOpen] = useState(true);
  const clearPieceSelection = React.useCallback(() => {
    setSelectedId("");
    setPickerDay(null);
  }, []);

  usePlannerDraftAutoSave({
    flavorId: selectedFlavorId,
    tasks,
    clients,
    plannerMonth: month,
    plannerYear: year,
    activeFlavorServices: activeFlavor.services,
    updateTaskFields,
    patchClientDossier,
    addTask,
  });

  const plannerSnapshot = useMemo(
    () => ({
      clientId: selectedClientId,
      mode,
      year,
      month,
      day: weekAnchor.day,
      taskId: selectedId || undefined,
      onlyUnassigned,
      inspectorOpen: agendaInspectorOpen,
    }),
    [
      selectedClientId,
      mode,
      year,
      month,
      weekAnchor.day,
      selectedId,
      onlyUnassigned,
      agendaInspectorOpen,
    ]
  );

  usePersistView(selectedFlavorId, "planner", plannerSnapshot, (saved) => {
    const now = new Date();
    const realToday: SimpleDate = {
      year: now.getFullYear(),
      month: now.getMonth(),
      day: now.getDate(),
    };
    setToday(realToday);

    const cached = saved.planner;
    const modeOk = cached?.mode === "agenda" || cached?.mode === "week" || cached?.mode === "month";
    // Los mensajes viejos pueden traer solo el ID y la pieza puede haberse movido.

    if (qpTask) {
      const parsedYear = linkedTask?.planYear ?? (qpYear !== null ? Number(qpYear) : NaN);
      const parsedMonth = linkedTask?.planMonth ?? (qpMonth !== null ? Number(qpMonth) : NaN);
      const parsedDay = linkedTask?.planDay ?? (qpDay !== null ? Number(qpDay) : NaN);
      const targetYear = Number.isFinite(parsedYear) ? parsedYear : realToday.year;
      const targetMonth =
        Number.isFinite(parsedMonth) && parsedMonth >= 0 && parsedMonth <= 11
          ? parsedMonth
          : realToday.month;
      const targetDay =
        Number.isFinite(parsedDay) && parsedDay >= 1 && parsedDay <= 31
          ? parsedDay
          : realToday.day;
      setSelectedClientId((linkedTask ? linkedTask.clientId : qpClient) || "all");
      setYear(targetYear);
      setMonth(targetMonth);
      setWeekAnchor({ year: targetYear, month: targetMonth, day: targetDay });
      setMode(cached && modeOk ? cached.mode : "agenda");
      setFocusTodayTick(0);
      setPickerDay(null);
      setSelectedId(qpTask);
      return;
    }

    if (
      cached &&
      modeOk &&
      Number.isFinite(cached.year) &&
      Number.isFinite(cached.month)
    ) {
      setSelectedClientId(cached.clientId ?? "");
      setMode(cached.mode);
      setYear(cached.year);
      setMonth(cached.month);
      const day = Number.isFinite(cached.day) ? cached.day : realToday.day;
      setWeekAnchor({ year: cached.year, month: cached.month, day });
      setPickerDay(null);
      if (typeof cached.inspectorOpen === "boolean") {
        setAgendaInspectorOpen(cached.inspectorOpen);
      }
      if (cached.year === realToday.year && cached.month === realToday.month) {
        setFocusTodayTick((n) => n + 1);
      }
      return;
    }
    setSelectedClientId("");
    setMonth(realToday.month);
    setYear(realToday.year);
    setWeekAnchor(realToday);
    setPickerDay(realToday.day);
    setFocusTodayTick((n) => n + 1);
    if (typeof cached?.onlyUnassigned === "boolean") {
      setOnlyUnassigned(cached.onlyUnassigned);
    }
    if (typeof cached?.inspectorOpen === "boolean") {
      setAgendaInspectorOpen(cached.inspectorOpen);
    }
  }, qpTask ? qpTask + (linkedTask ? ":loaded" : ":waiting") : "");

  useEffect(() => {
    const scope = parseTaskAssigneeScope(qpAssignee);
    if (!scope) return;
    const t = window.setTimeout(() => {
      if (scope === "unassigned") {
        setOnlyUnassigned(true);
        setOnlyMine(false);
      } else if (scope === "mine") {
        setOnlyMine(true);
        setOnlyUnassigned(false);
        if (!selectedClientId) setSelectedClientId("all");
      }
    }, 0);
    return () => window.clearTimeout(t);
  }, [qpAssignee, selectedClientId]);

  // Cierra el selector de clientes al clickear afuera o presionar Escape
  useEffect(() => {
    if (!clientDropdownOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (dropdownRef.current?.contains(target)) return;
      if (clientPickerPanelRef.current?.contains(target)) return;
      setClientDropdownOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setClientDropdownOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [clientDropdownOpen]);

  const activeClients = useMemo(
    () => clients.filter((client) => !client.archivedAt),
    [clients]
  );
  const isAllClients = selectedClientId === "all";
  const selectedClient =
    isAllClients || !selectedClientId
      ? undefined
      : activeClients.find((c) => c.id === selectedClientId);

  const viewedIds = useViewedClients(selectedFlavorId,currentUser?.id,selectedClient?.id);
  const shortcuts = viewedIds.flatMap(id=>activeClients.filter(client=>client.id===id)).slice(0,5);
  function chooseClient(id:string) {
    setSelectedClientId(id);
    touchRecentClient(id);
    clearPieceSelection();
    setClientDropdownOpen(false);
    setClientSearch("");
  }
  const showClientPresetsSidebar = Boolean(!isAllClients && selectedClient);
  const selectionPending =
    Boolean(selectedClientId) && selectedClientId !== "all" && !selectedClient && !hydrated;
  const archivedClientIds = useMemo(
    () => new Set(clients.filter((c) => c.archivedAt).map((c) => c.id)),
    [clients]
  );

  const matchingClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return activeClients;
    return activeClients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.industryCategory.toLowerCase().includes(q)
    );
  }, [activeClients, clientSearch]);

  const plannerScope = useMemo<PlannerTaskScopeInput>(
    () => ({
      selectedClientId,
      isAllClients,
      selectedClient,
      archivedClientIds,
      onlyUnassigned,
      onlyMine,
      currentUserId: currentUser?.id ?? null,
    }),
    [
      selectedClientId,
      isAllClients,
      selectedClient,
      archivedClientIds,
      onlyUnassigned,
      onlyMine,
      currentUser?.id,
    ]
  );

  // Sin filtro de búsqueda global: el topbar no debe ocultar borradores recién creados en Agenda.
  const clientScopedTasks = useMemo(
    () => filterPlannerScopedTasks(tasks, plannerScope),
    [tasks, plannerScope]
  );

  // Todas las publicaciones activas del mes/año (para el selector interno del Informe PDF)
  const allMonthTasks = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.status !== "finalizada" &&
          t.itemType !== "task" &&
          (!t.clientId || !archivedClientIds.has(t.clientId)) &&
          t.planMonth === month &&
          t.planYear === year
      ),
    [tasks, archivedClientIds, month, year]
  );

  const clientMonthTasks = useMemo(
    () => filterPlannerMonthTasks(clientScopedTasks, month, year),
    [clientScopedTasks, month, year]
  );

  const selectedTask = selectedId
    ? (clientMonthTasks.find((t) => t.id === selectedId) ??
      clientScopedTasks.find((t) => t.id === selectedId))
    : undefined;

  useEffect(() => {
    if (!selectedId || !selectedClient || isAllClients) return;
    const task =
      clientMonthTasks.find((t) => t.id === selectedId) ??
      clientScopedTasks.find((t) => t.id === selectedId);
    if (task && task.clientId !== selectedClient.id) {
      const t = window.setTimeout(() => clearPieceSelection(), 0);
      return () => window.clearTimeout(t);
    }
  }, [
    selectedId,
    selectedClient,
    isAllClients,
    clientMonthTasks,
    clientScopedTasks,
    clearPieceSelection,
  ]);
  const dayTasksForPicker =
    pickerDay != null
      ? clientMonthTasks.filter((t) => t.planDay === pickerDay)
      : [];

  const jumpToMonthYear = (nextYear: number, nextMonth: number) => {
    setYear(nextYear);
    setMonth(nextMonth);
    const isTodayPeriod =
      today !== null && today.year === nextYear && today.month === nextMonth;
    const targetDay = isTodayPeriod ? today.day : 1;
    setWeekAnchor({ year: nextYear, month: nextMonth, day: targetDay });
    setPickerDay(isTodayPeriod ? today.day : null);
  };

  const prevMonth = () => {
    if (month === 0) jumpToMonthYear(year - 1, 11);
    else jumpToMonthYear(year, month - 1);
  };

  const nextMonth = () => {
    if (month === 11) jumpToMonthYear(year + 1, 0);
    else jumpToMonthYear(year, month + 1);
  };

  const goToToday = () => {
    const target: SimpleDate = today ?? {
      year: new Date().getFullYear(),
      month: new Date().getMonth(),
      day: new Date().getDate(),
    };
    setYear(target.year);
    setMonth(target.month);
    setWeekAnchor(target);
    setPickerDay(target.day);
    setFocusTodayTick((n) => n + 1);
  };

  const handleWeekAnchorChange = (nextAnchor: SimpleDate) => {
    setWeekAnchor(nextAnchor);
    if (nextAnchor.month !== month) setMonth(nextAnchor.month);
    if (nextAnchor.year !== year) setYear(nextAnchor.year);
  };

  const billableMonthTasks = clientMonthTasks.filter(
    (t) => !t.tags?.includes("nota_interna")
  );
  const pubCount = billableMonthTasks.reduce(
    (sum, t) => sum + (t.pubCount ?? 0),
    0
  );
  const designCount = billableMonthTasks.reduce(
    (sum, t) => sum + (t.disCount ?? 0),
    0
  );
  const videoCount = billableMonthTasks.reduce(
    (sum, t) => sum + (t.vidCount ?? 0),
    0
  );
  const doneCount = billableMonthTasks.filter(
    (t) => t.status === "completada"
  ).length;

  const clientPalette = selectedClient
    ? CLIENT_PALETTES[selectedClient.palette]
    : CLIENT_PALETTES.rose;

  // Presencia en vivo por Supabase Realtime Presence (0 queries a Postgres)
  const presenceClientKey = isAllClients ? "all" : (selectedClient?.id ?? null);
  const plannerPeers = useWorkspacePresence({
    flavorId: selectedFlavorId,
    room: "planner",
    currentUser,
    state: {
      clientId: presenceClientKey,
      taskId: selectedTask?.id ?? null,
      editing: Boolean(selectedTask),
    },
  });

  const peersHere = useMemo(
    () =>
      plannerPeers.filter(
        (p) =>
          isAllClients ||
          p.clientId === "all" ||
          (presenceClientKey && p.clientId === presenceClientKey)
      ),
    [plannerPeers, isAllClients, presenceClientKey]
  );

  const taskEditors = useMemo(() => {
    const map: Record<string, PresencePeer> = {};
    for (const peer of plannerPeers) {
      if (peer.taskId && !map[peer.taskId]) {
        map[peer.taskId] = peer;
      }
    }
    return map;
  }, [plannerPeers]);

  // En mobile (< lg) ocultamos la vista Agenda y usamos Semana automáticamente; desktop intacto.
  const effectiveMode: PlannerMode = isMobileViewport && mode === "agenda" ? "week" : mode;
  const visibleModes = useMemo(
    () => (isMobileViewport ? MODES.filter((m) => m.id !== "agenda") : MODES),
    [isMobileViewport],
  );

  return (
    <>
    <RevealStack
      className="flex w-full min-w-0 flex-col gap-4 lg:h-full lg:min-h-0 lg:flex-1"
      itemClassName={(index) =>
        index === 0
          ? "section-sticky-header min-w-0 shrink-0 px-1 pb-2 lg:pt-2 lg:pb-3"
          : "flex min-h-0 min-w-0 flex-1 flex-col lg:overflow-hidden"
      }
    >
      <div className="space-y-3">
        <div className="flex min-w-0 w-full flex-col gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2 lg:gap-3">
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2 lg:flex lg:gap-3 min-w-0">
          <h1 className="font-editorial text-xl md:text-3xl font-bold text-[#141413]">
            Planificador
          </h1>

          {/* Selector de Cliente Escalable (Dropdown con búsqueda interna y cierre al clickear afuera) */}
          <div ref={dropdownRef} className="relative min-w-0">
            <button data-tour="account"
              ref={clientPickerTriggerRef}
              type="button"
              onClick={() => {
                setClientDropdownOpen((o) => {
                  const next = !o;
                  if (next) queueMicrotask(() => syncClientPickerPanel());
                  return next;
                });
              }}
              className="inline-flex min-h-10 w-full min-w-0 items-center gap-1.5 rounded-xl bg-white border border-[#E6E2D8] hover:border-[#141413] px-2 py-2 text-xs font-bold shadow-2xs cursor-pointer lg:w-auto lg:gap-2.5 lg:px-3.5"
            >
              <span
                className="w-3 h-3 rounded-sm shrink-0"
                style={{
                  backgroundColor: isAllClients
                    ? "var(--ui-accent-ink)"
                    : selectedClient
                      ? clientPalette.bg
                      : "#E6E2D8",
                }}
              />
              <span className="min-w-0 flex-1 truncate text-left">{isAllClients ? "Todos los clientes" : (selectedClient?.name ?? "Elegir cliente")}</span>
              {!isAllClients && selectedClient && (
                <span className="hidden text-[10px] font-semibold text-[#9A968E] lg:inline">
                  ({selectedClient.industryCategory})
                </span>
              )}
              <ChevronDown className="w-3.5 h-3.5 text-[#5C5A55]" />
            </button>

            {typeof document !== "undefined" &&
              createPortal(
                <AnimatePresence>
                  {clientDropdownOpen && (
                    <motion.div
                      ref={clientPickerPanelRef}
                      style={clientPickerPanelStyle}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 4 }}
                      transition={MOTION_SPRINGS.snappy}
                      className="glass-dropdown-surface space-y-2 rounded-2xl border border-[#E6E2D8] bg-white p-2.5 shadow-[var(--shadow-float)]"
                    >
                      <div className="planner-search flex items-center gap-2 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3 py-2">
                        <Search className="w-3.5 h-3.5 text-[#9A968E]" />
                        <input
                          type="text"
                          autoFocus
                          value={clientSearch}
                          onChange={(e) => setClientSearch(e.target.value)}
                          placeholder="Buscar cliente o rubro..."
                          className="w-full min-w-0 bg-transparent text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
                        />
                      </div>
                      <div className="max-h-56 overflow-y-auto overscroll-contain space-y-1">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedClientId("all");
                            clearPieceSelection();
                            setClientDropdownOpen(false);
                            setClientSearch("");
                          }}
                          className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold cursor-pointer ${
                            isAllClients
                              ? "ui-accent"
                              : "hover:bg-[var(--bg-canvas)] text-[#141413]"
                          }`}
                        >
                          <span>Todos los clientes (vista global)</span>
                          <span className="text-[10px] opacity-65">{activeClients.length}</span>
                        </button>
                        {matchingClients.map((c) => {
                          const pal = CLIENT_PALETTES[c.palette];
                          const active = c.id === selectedClient?.id;
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => chooseClient(c.id)}
                              className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold cursor-pointer ${
                                active
                                  ? "ui-accent"
                                  : "hover:bg-[var(--bg-canvas)] text-[#141413]"
                              }`}
                            >
                              <span className="flex items-center gap-2 truncate">
                                <span
                                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                                  style={{ backgroundColor: pal.bg }}
                                />
                                <span className="truncate">{c.name}</span>
                              </span>
                              <span className="max-w-[38%] truncate text-[11px] font-medium opacity-85">
                                {c.industryCategory}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>,
                document.body
              )}
          </div>
        </div>

        {shortcuts.length>0 && (
          <nav aria-label="Últimos clientes vistos" className="hidden lg:flex min-w-0 items-center gap-1.5 overflow-x-auto py-0.5 sm:flex-1 sm:max-w-full">
            {shortcuts.map(c=>(
              <motion.button key={c.id} type="button" transition={MOTION_SPRINGS.snappy}
                aria-pressed={selectedClientId===c.id} title={c.name} onClick={()=>chooseClient(c.id)}
                className="ui-option inline-flex min-h-8 min-w-0 max-w-32 shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-2 text-[11px] font-bold cursor-pointer">
                <span aria-hidden className="size-2.5 shrink-0 rounded-sm" style={{backgroundColor:CLIENT_PALETTES[c.palette].bg}}/>
                <span className="truncate">{c.name}</span>
              </motion.button>
            ))}
          </nav>
        )}
        </div>
        {/* Fila 2 compacta: Mes/Año + Hoy (+ Más en mobile; Deshacer y PDF en desktop) */}
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 lg:gap-2 lg:justify-end">
          <div className="inline-flex flex-1 lg:flex-none items-center justify-between gap-0.5 lg:gap-1 rounded-xl bg-white border border-[#E6E2D8] p-1">
            <button
              type="button"
              onClick={prevMonth}
              aria-label="Mes anterior"
              className="w-7 h-7 rounded-lg hover:bg-[var(--bg-canvas-alt)] flex items-center justify-center cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <ListboxSelect
              ariaLabel="Mes del planificador"
              value={month}
              triggerClassName="border-transparent hover:bg-[var(--bg-canvas-alt)]"
              onChange={(idx) => jumpToMonthYear(year, idx)}
              options={MONTHS.map((m, idx) => ({ value: idx, label: m }))}
            />
            <ListboxSelect
              ariaLabel="Año del planificador"
              value={year}
              mono
              triggerClassName="border-transparent hover:bg-[var(--bg-canvas-alt)]"
              onChange={(y) => jumpToMonthYear(y, month)}
              options={YEARS.map((y) => ({ value: y, label: String(y) }))}
            />
            <button
              type="button"
              onClick={nextMonth}
              aria-label="Mes siguiente"
              className="w-7 h-7 rounded-lg hover:bg-[var(--bg-canvas-alt)] flex items-center justify-center cursor-pointer shrink-0"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleUndo}
            disabled={!canUndoTask}
            title={
              canUndoTask && lastUndoTaskLabel
                ? `Deshacer: ${lastUndoTaskLabel} (Ctrl+Z)`
                : "No hay acciones para deshacer (Ctrl+Z)"
            }
            className={`hidden lg:inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition-colors ${
              canUndoTask
                ? "bg-white border-[#E6E2D8] hover:border-[#141413] text-[#141413] cursor-pointer"
                : "bg-[var(--bg-canvas)] border-[#E6E2D8]/70 text-[#9A968E] opacity-55 cursor-not-allowed"
            }`}
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Deshacer</span>
            {undoTaskCount > 0 && (
              <span className="rounded-md bg-[var(--bg-canvas-alt)] px-1.5 py-0.2 text-[10px] font-mono tabular-nums">
                {undoTaskCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={goToToday}
            title="Ir al día de hoy"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-white border border-[#E6E2D8] hover:border-[#141413] px-2.5 lg:px-3 py-2 text-xs font-bold text-[#141413] cursor-pointer transition-colors shrink-0"
          >
            <CalendarCheck2 className="w-3.5 h-3.5 text-[var(--ui-accent-ink)]" />
            <span>Hoy</span>
          </button>

          <button data-tour="report"
            type="button"
            onClick={() => setReportOpen(true)}
            className="keep-light hidden lg:inline-flex items-center gap-1.5 rounded-xl bg-[#FCE694] hover:bg-[#EED06B] text-[#452E04] px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Informe PDF</span>
          </button>

          <button data-tour="report"
            type="button"
            aria-expanded={mobileToolsOpen}
            onClick={() => setMobileToolsOpen((v) => !v)}
            className={`lg:hidden inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs font-bold cursor-pointer shrink-0 transition-colors ${
              mobileToolsOpen || onlyUnassigned
                ? "ui-accent border-transparent"
                : "bg-white border-[#E6E2D8] text-[#141413]"
            }`}
          >
            {mobileToolsOpen ? (
              <X className="w-3.5 h-3.5" />
            ) : (
              <SlidersHorizontal className="w-3.5 h-3.5" />
            )}
            <span>Más</span>
          </button>
        </div>
      </div>

      {/* Mobile: panel colapsable con PDF, Sin asignar, Deshacer y resumen numérico */}
      {mobileToolsOpen && (
        <div className="lg:hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="keep-light inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-[#FCE694] text-[#452E04] px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Informe PDF</span>
            </button>
            <button
              type="button"
              aria-pressed={onlyUnassigned}
              onClick={() => setOnlyUnassigned((value) => !value)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                onlyUnassigned
                  ? "bg-[#141413] border-[#141413] text-white"
                  : "bg-white border-[#E6E2D8] text-[#141413]"
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span>Sin asignar</span>
            </button>
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndoTask}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                canUndoTask
                  ? "bg-white border-[#E6E2D8] text-[#141413] cursor-pointer"
                  : "bg-[var(--bg-canvas)] border-[#E6E2D8]/70 text-[#9A968E] opacity-55 cursor-not-allowed"
              }`}
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Deshacer{undoTaskCount > 0 ? ` (${undoTaskCount})` : ""}</span>
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            <span className="keep-light rounded-lg bg-[#DBEAFE] text-[#1E3A8A] border border-[#BFDBFE] px-2.5 py-1 tabular-nums">
              PUB: {pubCount}
            </span>
            <span className="ui-accent-soft rounded-lg border px-2.5 py-1 tabular-nums">
              DIS: {designCount}
            </span>
            <span className="keep-light rounded-lg bg-[#FEF3C7] text-[#78350F] border border-[#FDE68A] px-2.5 py-1 tabular-nums">
              VID: {videoCount}
            </span>
            <span className="rounded-lg bg-white border border-[#E6E2D8] px-2.5 py-1 tabular-nums">
              Completadas: {doneCount}/{clientMonthTasks.length}
            </span>
          </div>
        </div>
      )}

      <AnimatePresence>
        {undoToast && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-1.5 text-[11px] font-bold text-[var(--text-primary)] shadow-xs"
          >
            <Undo2 className="w-3.5 h-3.5 text-[#D97706]" />
            <span>{undoToast}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Contadores (solo desktop; en mobile viven en "Más") + Selector de Vista (mobile: Semana|Mes; desktop: Agenda|Semana|Mes) */}
      <div className="flex min-w-0 w-full flex-wrap items-center gap-2 lg:gap-3">
        <div className="hidden lg:flex min-w-0 flex-1 flex-wrap items-center gap-2 text-xs font-bold">
          <span className="keep-light rounded-lg bg-[#DBEAFE] text-[#1E3A8A] border border-[#BFDBFE] px-3 py-1.5 tabular-nums">
            PUB: {pubCount}
          </span>
          <span className="ui-accent-soft rounded-lg border px-3 py-1.5 tabular-nums">
            DIS: {designCount}
          </span>
          <span className="keep-light rounded-lg bg-[#FEF3C7] text-[#78350F] border border-[#FDE68A] px-3 py-1.5 tabular-nums">
            VID: {videoCount}
          </span>
          <span className="rounded-lg bg-white border border-[#E6E2D8] px-3 py-1.5 tabular-nums">
            Completadas: {doneCount}/{clientMonthTasks.length}
          </span>
          {peersHere.length > 0 && (
            <span
              title={`En este planificador ahora: ${peersHere.map((p) => p.name).join(", ")}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="flex -space-x-1.5">
                {peersHere.slice(0, 4).map((peer) => (
                  <ProfileAvatar
                    key={peer.userId}
                    icon={peer.icon}
                    color={peer.color}
                    avatarUrl={peer.avatarUrl}
                    size="xs"
                  />
                ))}
              </span>
              <span className="hidden sm:inline">
                {peersHere.length === 1 ? peersHere[0].name : `${peersHere.length} viendo`}
              </span>
            </span>
          )}
          <button
            type="button"
            aria-pressed={onlyUnassigned}
            onClick={() => setOnlyUnassigned((value) => !value)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 tabular-nums transition-colors cursor-pointer ${
              onlyUnassigned
                ? "bg-[#141413] border-[#141413] text-white"
                : "bg-white border-[#E6E2D8] text-[#141413] hover:border-[#141413]"
            }`}
          >
            <UserPlus className="w-3.5 h-3.5 shrink-0" />
            Sin asignar
          </button>
        </div>

        <div className="ml-auto flex w-full lg:w-auto shrink-0 flex-wrap items-center justify-end gap-2">
          <SlidingGroup data-tour="calendar" className="grid w-full grid-cols-2 lg:inline-flex lg:w-auto max-w-full items-center rounded-xl bg-white border border-[#E6E2D8] p-1">
            {visibleModes.map((m) => {
              const active = effectiveMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  aria-pressed={active}
                  className="ui-option inline-flex items-center justify-center gap-1.5 min-h-9 rounded-lg px-2 text-xs font-bold cursor-pointer sm:px-3.5"
                >
                  <m.Icon className="size-3.5" aria-hidden="true" />
                  {m.label}
                </button>
              );
            })}
          </SlidingGroup>
          {effectiveMode === "agenda" ? (
            <button
              type="button"
              aria-pressed={agendaInspectorOpen}
              aria-label={
                agendaInspectorOpen
                  ? "Ocultar panel de edición"
                  : "Mostrar panel de edición"
              }
              title={
                agendaInspectorOpen
                  ? "Ocultar panel de edición"
                  : "Mostrar panel de edición"
              }
              onClick={() => setAgendaInspectorOpen((open) => !open)}
              className={`hidden lg:inline-flex items-center gap-1.5 rounded-xl border min-h-9 px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                agendaInspectorOpen
                  ? "bg-white border-[#E6E2D8] text-[#141413] hover:border-[#141413]"
                  : "bg-[#141413] border-[#141413] text-white"
              }`}
            >
              {agendaInspectorOpen ? (
                <PanelRightClose className="size-3.5 shrink-0" />
              ) : (
                <PanelRightOpen className="size-3.5 shrink-0" />
              )}
              Editor
            </button>
          ) : null}
        </div>
      </div>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:overflow-hidden">
        {selectionPending ? null : !isAllClients && !selectedClient ? (
          <div className="rounded-2xl ui-panel p-8 text-center space-y-2">
            {activeClients.length === 0 ? (
              <>
                <p className="font-editorial text-lg font-bold text-[#141413]">
                  Todavía no hay clientes activos
                </p>
                <p className="text-xs text-[#5C5A55]">
                  Creá un cliente en la sección Clientes o cambiá a «Todos los clientes» para planificar tareas internas.
                </p>
              </>
            ) : (
              <>
                <p className="font-editorial text-lg font-bold text-[#141413]">
                  Ninguna entrada visible
                </p>
                <p className="text-xs text-[#5C5A55]">
                  Elegí un cliente, o la vista global, para ver su plan. La próxima vez se abre esa misma vista.
                </p>
              </>
            )}
          </div>
        ) : (
          <motion.div
            key={`${effectiveMode}-${isAllClients ? "all" : selectedClient?.id}-${month}-${year}`}
            initial={false}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="flex min-h-0 min-w-0 flex-1 flex-col"
          >
            {effectiveMode === "agenda" && (
              <div className={PLANNER_SPLIT}>
                <div className={PLANNER_MAIN_COL(!agendaInspectorOpen)}>
                  <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:h-full lg:overflow-hidden">
                    <ClientAgendaPlanner
                      clientId={
                        isAllClients ? "" : (selectedClient?.id ?? selectedClientId)
                      }
                      month={month}
                      year={year}
                      today={today}
                      focusTodayTick={focusTodayTick}
                      linkedId={linkedTask?.id}
                      plannerScope={plannerScope}
                      selectedId={selectedId}
                      onSelectTask={setSelectedId}
                      taskEditors={taskEditors}
                    />
                  </div>
                </div>
                {agendaInspectorOpen ? (
                  <div className={`${PLANNER_SIDE_COL} gap-3`}>
                    {showClientPresetsSidebar && selectedClient ? (
                      <ClientPublicationPresetsPanel
                        clientId={selectedClient.id}
                        month={month}
                        year={year}
                      />
                    ) : null}
                    <UpcomingInspector
                      task={selectedTask}
                      flavorId={selectedFlavorId}
                      fixedClientId={!isAllClients && selectedClientId ? selectedClientId : undefined}
                      lockedBy={
                        selectedTask ? (taskEditors[selectedTask.id] ?? null) : null
                      }
                    />
                  </div>
                ) : null}
              </div>
            )}

            {effectiveMode !== "agenda" && (
              <div className={PLANNER_SPLIT}>
                <div className={PLANNER_MAIN_COL(false)}>
                  <div className={PLANNER_SCROLL}>
                    {effectiveMode === "week" && (
                      <WeekGrid
                        clientId={selectedClient?.id ?? ""}
                        weekAnchor={weekAnchor}
                        today={today}
                        onChangeWeekAnchor={handleWeekAnchorChange}
                        onGoToday={goToToday}
                        tasks={clientScopedTasks}
                        selectedId={selectedId}
                        onSelect={(id) => {
                          setPickerDay(null);
                          setSelectedId(id);
                        }}
                      />
                    )}
                    {effectiveMode === "month" && (
                      <MonthGrid
                        clientId={selectedClient?.id ?? ""}
                        tasks={clientMonthTasks}
                        month={month}
                        year={year}
                        today={today}
                        selectedDay={pickerDay}
                        selectedId={selectedId}
                        onSelect={(id) => {
                          setPickerDay(null);
                          setSelectedId(id);
                        }}
                        onSelectDay={(day) => setPickerDay(day)}
                      />
                    )}
                  </div>
                </div>
                <div className={`${PLANNER_SIDE_COL} gap-3`}>
                  {showClientPresetsSidebar && selectedClient ? (
                    <ClientPublicationPresetsPanel
                      clientId={selectedClient.id}
                      month={month}
                      year={year}
                    />
                  ) : null}
                  <UpcomingInspector
                    task={selectedTask}
                    flavorId={selectedFlavorId}
                    fixedClientId={!isAllClients && selectedClientId ? selectedClientId : undefined}
                    lockedBy={selectedTask ? (taskEditors[selectedTask.id] ?? null) : null}
                    pickerDay={pickerDay}
                    dayTasks={dayTasksForPicker}
                    onSelectFromDay={(id) => {
                      setPickerDay(null);
                      setSelectedId(id);
                    }}
                  />
                </div>
              </div>
            )}
          </motion.div>
        )}
      </div>
    </RevealStack>

      <MonthlyReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        initialClientId={selectedClient?.id ?? "all"}
        clients={activeClients}
        monthLabel={MONTHS[month]}
        year={year}
        allMonthTasks={allMonthTasks}
      />
    </>
  );
}

/** Evita re-renders del árbol pesado cuando solo cambia chrome ajeno (p. ej. sidebar). */
export const PlannerView = React.memo(PlannerViewInner);
