"use client";

import { SlidingGroup } from "@/components/ui/SlidingGroup";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { ArrowUpRight, Check, ChevronDown, Layers, Lightbulb, Search, SlidersHorizontal, Smartphone, UserCheck, UserPlus } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { usePersistView } from "@/lib/viewCache";
import {
  CLIENT_PALETTES,
  TASK_PRIORITY_META,
  compareTasksByPriorityAndDate,
  normalizeTaskPriority,
} from "@/lib/types";
import { TaskTypeBadge } from "@/components/tasks/TaskTypeBadge";
import {
  BENTO_CONTAINER_VARIANTS,
  BENTO_ITEM_VARIANTS,
} from "@/lib/motion/presets";
import { BentoCard } from "@/components/ui/BentoCard";
import { PillFilter } from "@/components/ui/PillFilter";
import { ProductionSummaryCard } from "./DashboardAnalytics";
import { TeamMemberFacepile } from "./TeamMemberFacepile";
import { ActiveTasksListPanel, TaskInspectorPanel } from "./MasterDetailList";
import { ShowcaseColumn } from "./ShowcaseColumn";
import { DashboardMetaChangesCard } from "./DashboardMetaChangesCard";
import { ListboxSelect } from "@/components/ui/ListboxSelect";
import {
  DASHBOARD_SECTIONS,
  readDashboardLayout,
  writeDashboardLayout,
  type DashboardLayoutPrefs,
  type DashboardSectionId,
} from "@/lib/dashboardLayout";
import { useSidebarSide } from "@/lib/sidebarDock";
import { TakeTaskButton } from "@/components/tasks/TakeTaskButton";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import { CollapsibleGrid } from "@/components/ui/CollapsibleGrid";
import { buildPlannerTaskDeepLink, buildTasksDeepLink } from "@/lib/taskDeepLinks";
import {
  countUnassignedActiveTasks,
  isTaskUnassigned,
  UNASSIGNED_MEMBER_FILTER,
  type DashboardMemberFilter,
} from "@/lib/taskAssignees";

const HEART_LINE = "M5 21 C32 4 62 25 91 13 S148 23 195 6";

function HeartTrace() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 200 28"
      className="dashboard-route"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
    >
      <path d={HEART_LINE} pathLength="100" strokeWidth="2.5" className="route-line" />
      <path d={HEART_LINE} pathLength="100" strokeWidth="7" className="route-tip" />
    </svg>
  );
}

const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

function formatMoM(current: number, previous: number): string {
  if (previous === 0) return current > 0 ? "+100%" : "0%";
  const delta = Math.round(((current - previous) / previous) * 100);
  return delta > 0 ? `+${delta}%` : `${delta}%`;
}

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return "Buenos días";
  if (hour >= 12 && hour < 20) return "Buenas tardes";
  return "Buenas noches";
}

/**
 * Vista principal Dashboard "Hoy":
 * Saludo dinámico por horario + pregunta/sugerencia estilo asistente,
 * filtro "Mis tareas" / "Equipo" y Bento Editorial.
 */
export function DashboardView() {
  const {
    currentUser,
    members,
    clients,
    tasks,
    resources,
    activeClientFilter,
    setActiveClientFilter,
    recentClientIds,
    onlyMyTasks,
    setOnlyMyTasks,
    searchQuery,
    selectedFlavorId,
  } = useAppStore();
  const [sidebarSide] = useSidebarSide();
  const [memberFilter, setMemberFilter] = useState<DashboardMemberFilter>("all");
  const [clientMenuOpen, setClientMenuOpen] = useState(false);
  const [clientSearch, setClientSearch] = useState("");
  const [clientMenuPos, setClientMenuPos] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const clientMenuRef = useRef<HTMLDivElement>(null);
  const clientMenuPanelRef = useRef<HTMLDivElement>(null);
  const clientMenuTriggerRef = useRef<HTMLButtonElement>(null);

  const updateClientMenuPos = useCallback(() => {
    const rect = clientMenuTriggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(288, window.innerWidth - 16);
    let left = rect.right - width;
    left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
    setClientMenuPos({ top: rect.bottom + 8, left, width });
  }, []);
  const [poolOpen, setPoolOpen] = useState(false);
  const [statsMonth, setStatsMonth] = useState(11);
  const [statsYear, setStatsYear] = useState(2026);
  const [layoutPrefs, setLayoutPrefs] = useState<DashboardLayoutPrefs>(() =>
    readDashboardLayout(null, null),
  );
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const archivedClientIds = useMemo(
    () => new Set(clients.filter((client) => client.archivedAt).map((client) => client.id)),
    [clients]
  );
  const visibleClients = useMemo(
    () => clients.filter((client) => !client.archivedAt),
    [clients]
  );
  const selectedClientFilter =
    activeClientFilter !== "all" && archivedClientIds.has(activeClientFilter) ? "all" : activeClientFilter;
  const clientFilter = selectedClientFilter;

  useEffect(() => {
    const t = window.setTimeout(
      () => setLayoutPrefs(readDashboardLayout(selectedFlavorId, currentUser?.id ?? null)),
      0,
    );
    return () => window.clearTimeout(t);
  }, [selectedFlavorId, currentUser?.id]);

  const toggleSection = (id: DashboardSectionId) => {
    setLayoutPrefs((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      writeDashboardLayout(selectedFlavorId, currentUser?.id ?? null, next);
      return next;
    });
  };

  useEffect(() => {
    if (!clientMenuOpen) {
      const t = window.setTimeout(() => setClientMenuPos(null), 0);
      return () => window.clearTimeout(t);
    }
    updateClientMenuPos();
    const raf = requestAnimationFrame(() => updateClientMenuPos());
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (clientMenuRef.current?.contains(target) || clientMenuPanelRef.current?.contains(target)) {
        return;
      }
      setClientMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setClientMenuOpen(false);
      }
    };
    const onScrollOrResize = () => updateClientMenuPos();
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [clientMenuOpen, updateClientMenuPos]);

  const activeTasks = useMemo(
    () =>
      tasks.filter(
        (t) => t.status !== "finalizada" && !archivedClientIds.has(t.clientId)
      ),
    [tasks, archivedClientIds]
  );

  const unassignedActiveCount = useMemo(
    () => countUnassignedActiveTasks(tasks, archivedClientIds),
    [tasks, archivedClientIds]
  );

  const unassignedActiveTasks = useMemo(
    () =>
      activeTasks
        .filter((t) => isTaskUnassigned(t.assigneeIds))
        .sort(compareTasksByPriorityAndDate),
    [activeTasks]
  );

  // Ordena los clientes visibles por actividad reciente del usuario (tareas, chat, planificador)
  // y muestra solo los 5 últimos antes del botón "Ver todos (N)".
  const orderedVisibleClients = useMemo(() => {
    const rank = new Map<string, number>();
    recentClientIds.forEach((id, idx) => rank.set(id, idx));

    // Fallback inicial: clientes con tareas activas recientes si aún no hay historial local
    const taskFallback = new Map<string, number>();
    activeTasks.forEach((t, idx) => {
      if (t.clientId && !taskFallback.has(t.clientId)) {
        taskFallback.set(t.clientId, idx);
      }
    });

    return [...visibleClients].sort((a, b) => {
      const ra = rank.has(a.id) ? rank.get(a.id)! : 10_000 + (taskFallback.get(a.id) ?? 10_000);
      const rb = rank.has(b.id) ? rank.get(b.id)! : 10_000 + (taskFallback.get(b.id) ?? 10_000);
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name);
    });
  }, [visibleClients, recentClientIds, activeTasks]);

  // Siempre muestra como máximo los últimos 4 clientes visitados (nunca más de 4).
  const displayedClientPills = useMemo(() => {
    const top4 = orderedVisibleClients.slice(0, 4);
    if (
      selectedClientFilter !== "all" &&
      !top4.some((c) => c.id === selectedClientFilter)
    ) {
      const selected = orderedVisibleClients.find((c) => c.id === selectedClientFilter);
      if (selected) return [selected, ...top4.slice(0, 3)];
    }
    return top4;
  }, [orderedVisibleClients, selectedClientFilter]);

  const dropdownClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return orderedVisibleClients;
    return orderedVisibleClients.filter((c) => c.name.toLowerCase().includes(q));
  }, [orderedVisibleClients, clientSearch]);

  const openTaskCountByMemberId = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of members) counts[m.id] = 0;
    for (const t of tasks) {
      if (t.status === "completada" || t.status === "descartada") continue;
      for (const id of t.assigneeIds) {
        if (id in counts) counts[id] += 1;
      }
    }
    return counts;
  }, [members, tasks]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (t.status === "finalizada" || archivedClientIds.has(t.clientId)) return false;
      const matchClient =
        clientFilter === "all" || t.clientId === clientFilter;
      const matchUser =
        !onlyMyTasks ||
        !currentUser ||
        t.assigneeIds.includes(currentUser.id);
      const matchMember =
        onlyMyTasks || memberFilter === "all"
          ? true
          : memberFilter === UNASSIGNED_MEMBER_FILTER
            ? isTaskUnassigned(t.assigneeIds)
            : t.assigneeIds.includes(memberFilter);
      const q = searchQuery.trim().toLowerCase();
      const matchQuery =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.tags.some((tag) => tag.toLowerCase().includes(q));
      return matchClient && matchUser && matchMember && matchQuery;
    });
  }, [tasks, clientFilter, onlyMyTasks, currentUser, memberFilter, searchQuery, archivedClientIds]);

  const [selectedTaskId, setSelectedTaskId] = useState(
    filteredTasks[0]?.id ?? "t1"
  );
  const [tasksAutoRotatePinned, setTasksAutoRotatePinned] = useState(false);
  const [metaOpen, setMetaOpen] = useState(false);
  const [tasksOpen, setTasksOpen] = useState(true);
  const [mobileShowcaseSignal, setMobileShowcaseSignal] = useState(0);
  const [showcaseHasItems, setShowcaseHasItems] = useState(false);
  const handleSelectTask = useCallback((id: string) => {
    setSelectedTaskId(id);
    setTasksAutoRotatePinned(true);
  }, []);
  const handleShowcaseOpenChange = useCallback((isOpen: boolean) => {
    setMetaOpen(isOpen);
    setTasksOpen(!isOpen);
  }, []);

  // Rotación automática de "Tareas activas" cada 5 s hasta que el usuario haga clic en una
  useEffect(() => {
    if (tasksAutoRotatePinned) return;
    if (typeof window === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const visible = filteredTasks.slice(0, 6);
    if (visible.length <= 1) return;

    const timer = window.setInterval(() => {
      if (document.hidden) return;
      setSelectedTaskId((prev) => {
        const idx = visible.findIndex((t) => t.id === prev);
        const nextIdx = idx >= 0 ? (idx + 1) % visible.length : 1 % visible.length;
        return visible[nextIdx].id;
      });
    }, 5000);

    return () => window.clearInterval(timer);
  }, [filteredTasks, tasksAutoRotatePinned]);

  // Sugerencia inteligente / random estilo Gemini / GPT + saludo por hora (evaluado en cliente)
  const [promptIndex, setPromptIndex] = useState(0);
  const [greeting, setGreeting] = useState("Hola");
  const dashboardSnapshot = useMemo(
    () => ({ memberId: memberFilter, statsMonth, statsYear }),
    [memberFilter, statsMonth, statsYear]
  );
  usePersistView(selectedFlavorId, "dashboard", dashboardSnapshot, (saved) => {
    const now = new Date();
    const cached = saved.dashboard;
    setGreeting(getTimeGreeting());
    setPromptIndex(Math.floor(Math.random() * 4));
    if (
      cached?.memberId === "all" ||
      cached?.memberId === UNASSIGNED_MEMBER_FILTER ||
      typeof cached?.memberId === "string"
    ) {
      setMemberFilter(cached.memberId);
    }
    if (typeof cached?.statsMonth === "number" && typeof cached?.statsYear === "number") {
      setStatsMonth(cached.statsMonth);
      setStatsYear(cached.statsYear);
      return;
    }
    setStatsMonth(now.getMonth());
    setStatsYear(now.getFullYear());
  });
  const suggestedTask =
    filteredTasks.find((t) => t.status === "en_progreso") ??
    filteredTasks.find((t) => t.status === "planificada") ??
    filteredTasks[0];
  const suggestedClient = clients.find(
    (c) => c.id === suggestedTask?.clientId
  );

  const prompts = [
    "¿En qué vas a trabajar hoy?",
    suggestedTask
      ? `¿Retomamos "${suggestedTask.title}" para ${suggestedClient?.name ?? "el cliente"} primero?`
      : "¿Qué entregable querés priorizar hoy?",
    "¿Planificamos las publicaciones y diseños de la semana?",
    suggestedTask
      ? `Tip del día: tenés "${suggestedTask.title}" listo para avanzar.`
      : "¿Revisamos el estado del equipo y clientes?",
  ];
  const activePrompt = prompts[promptIndex % prompts.length];
  const [pausedPrompt, setPausedPrompt] = useState(false);
  React.useEffect(() => {
    if (pausedPrompt) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setPromptIndex(i => (i + 1) % prompts.length);
    }, 12000);
    return () => window.clearInterval(timer);
  }, [pausedPrompt, prompts.length]);

  const doneTasks = filteredTasks.filter((t) => t.status === "completada").length;
  const inProgressTasks = filteredTasks.filter(
    (t) => t.status === "en_progreso"
  ).length;
  const activeResources =
    activeClientFilter === "all"
      ? resources.length
      : resources.filter((r) => r.clientId === activeClientFilter).length;

  const monthTasks = useMemo(
    () =>
      filteredTasks.filter(
        (t) => t.planMonth === statsMonth && t.planYear === statsYear
      ),
    [filteredTasks, statsMonth, statsYear]
  );
  const prevPeriod =
    statsMonth === 0
      ? { month: 11, year: statsYear - 1 }
      : { month: statsMonth - 1, year: statsYear };
  const prevMonthTasks = useMemo(
    () =>
      filteredTasks.filter(
        (t) => t.planMonth === prevPeriod.month && t.planYear === prevPeriod.year
      ),
    [filteredTasks, prevPeriod.month, prevPeriod.year]
  );
  const monthDone = monthTasks.filter((t) => t.status === "completada").length;
  const prevMonthDone = prevMonthTasks.filter((t) => t.status === "completada").length;
  const tasksDelta = formatMoM(monthTasks.length, prevMonthTasks.length);
  const doneDelta = formatMoM(monthDone, prevMonthDone);

  return (
    <div className="space-y-4 min-w-0">
      <motion.div
        layout
        initial="hidden"
        animate="visible"
        variants={{
          hidden: {},
          visible: { transition: { staggerChildren: 0.025 } },
        }}
        transition={{ layout: { duration: 0.44, ease: [0.22, 1, 0.36, 1] } }}
        className={`grid min-w-0 grid-cols-1 gap-5 items-start ${
          sidebarSide === "right"
            ? "xl:grid-cols-[minmax(21rem,25.5rem)_minmax(0,1fr)]"
            : "xl:grid-cols-[minmax(0,1fr)_minmax(21rem,25.5rem)]"
        }`}
      >
        <motion.div
          layout
          transition={{ layout: { duration: 0.44, ease: [0.22, 1, 0.36, 1] } }}
          variants={{
            hidden: {},
            visible: { transition: { staggerChildren: 0.022 } },
          }}
          className={`min-w-0 space-y-5 ${
            sidebarSide === "right" ? "xl:order-2" : "xl:order-1"
          }`}
        >
        {/* Fila 1: Saludo + subtítulo (izq) | Todo el equipo / Mis tareas (der) */}
        <motion.div
          variants={BENTO_ITEM_VARIANTS}
          className="flex flex-wrap items-center justify-between gap-3"
        >
          <div className="min-w-0 flex-[1_1_18rem]">
            <h1 className="font-editorial text-2xl md:text-3xl font-bold tracking-tight text-[#141413]">
              {greeting}, {currentUser?.name ?? "Equipo"}
            </h1>
            <div onMouseEnter={() => setPausedPrompt(true)} onMouseLeave={() => setPausedPrompt(false)}>
              <AnimatePresence mode="wait">
                <motion.div
                  key={activePrompt}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2 }}
                  className="mt-1 flex items-center gap-2 text-[var(--text-secondary)]"
                >
                  <motion.span
                    aria-hidden
                    initial={{ rotate: -20, scale: 0.8 }}
                    animate={{ rotate: [-20, 9, 0], scale: [0.8, 1.12, 1] }}
                    transition={{ duration: 0.48, ease: "easeOut" }}
                    className="shrink-0 text-[var(--ui-accent-ink)]"
                  >
                    <Lightbulb className="size-4" />
                  </motion.span>
                  <span className="truncate text-[13px] font-medium leading-snug" title={activePrompt}>
                    {activePrompt}
                  </span>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          <div className="flex w-full min-w-0 flex-wrap items-center gap-2 sm:w-auto">
          {showcaseHasItems && (
            <button
              type="button"
              onClick={() => setMobileShowcaseSignal((n) => n + 1)}
              className="xl:hidden inline-flex min-h-8 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-primary)] cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5 text-[var(--ui-accent-ink)]" />
              Publicados
            </button>
          )}
          <button data-tour="customize"
            type="button"
            aria-expanded={customizeOpen}
            onClick={() => setCustomizeOpen((open) => !open)}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-bold text-[var(--text-primary)] cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Personalizar
          </button>
          <SlidingGroup data-tour="scope" className="inline-flex min-w-0 w-full sm:w-auto max-w-full overflow-x-auto items-center rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-1 shadow-[var(--shadow-card)] [-webkit-overflow-scrolling:touch]">
            <button
              type="button"
              onClick={() => { setMemberFilter("all"); setOnlyMyTasks(false); }}
              aria-pressed={!onlyMyTasks}
              className="ui-option inline-flex min-h-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              <span className="relative z-10">Todo el equipo ({activeTasks.length})</span>
            </button>
            <button
              type="button"
              onClick={() => { setMemberFilter("all"); setOnlyMyTasks(true); }}
              aria-pressed={onlyMyTasks}
              className="ui-option inline-flex min-h-8 shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              <UserCheck className="w-3 h-3 relative z-10" />
              <span className="relative z-10">
                Mis tareas (
                {currentUser
                  ? activeTasks.filter((t) => t.assigneeIds.includes(currentUser.id)).length
                  : 0}
                )
              </span>
            </button>
          </SlidingGroup>
          </div>
        </motion.div>

        <AnimatePresence initial={false}>
        {customizeOpen ? (
          <motion.div
            initial={{ opacity: 0, y: -6, height: 0 }}
            animate={{ opacity: 1, y: 0, height: "auto" }}
            exit={{ opacity: 0, y: -4, height: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2">
            <p className="text-[11px] font-bold text-[var(--text-secondary)]">
              Mostrar u ocultar bloques del dashboard. Se guarda en este navegador.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {DASHBOARD_SECTIONS.map((section, index) => {
                const on = layoutPrefs[section.id];
                return (
                  <motion.button
                    key={section.id}
                    type="button"
                    aria-pressed={on}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, delay: index * 0.03 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => toggleSection(section.id)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                      on
                        ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-surface)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {section.label}
                  </motion.button>
                );
              })}
            </div>
          </div>
          </motion.div>
        ) : null}
        </AnimatePresence>

        {/* Fila 2: Píldoras de clientes (máx. 4 recientes) + dropdown "Ver todos" | EQUIPO HOY */}
        <motion.div
          variants={BENTO_CONTAINER_VARIANTS}
          className={`relative flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3 overflow-visible ${
            clientMenuOpen ? "z-[80]" : "z-20"
          }`}
        >
          <div className="client-pill-strip flex h-9 min-w-0 w-full sm:flex-1 flex-nowrap items-center gap-2 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <motion.div variants={BENTO_ITEM_VARIANTS} className="shrink-0">
              <PillFilter
                label="Todos los clientes"
                active={selectedClientFilter === "all"}
                iconBg="var(--ui-accent-soft)"
                icon={<Layers className="w-3.5 h-3.5" />}
                onClick={() => {
                  setActiveClientFilter("all");
                }}
                className="!h-9 !py-0"
              />
            </motion.div>
            {displayedClientPills.map((client) => {
              const palette = CLIENT_PALETTES[client.palette];
              return (
                <motion.div key={client.id} variants={BENTO_ITEM_VARIANTS} className="shrink-0">
                  <PillFilter
                    label={client.name}
                    active={selectedClientFilter === client.id}
                    iconBg={palette.bg}
                    icon={
                      <span className="text-[10px] font-extrabold">
                        {client.name.slice(0, 2).toUpperCase()}
                      </span>
                    }
                    onClick={() => {
                      setActiveClientFilter(client.id);
                    }}
                    className="!h-9 !py-0"
                  />
                </motion.div>
              );
            })}
          </div>

          <div className="flex min-w-0 w-full max-w-full items-center justify-end gap-2 overflow-hidden sm:w-auto sm:gap-3">
          {visibleClients.length > 4 && (
            <div ref={clientMenuRef} className="relative shrink-0">
              <button
                ref={clientMenuTriggerRef}
                type="button"
                aria-expanded={clientMenuOpen}
                aria-haspopup="listbox"
                onClick={() => {
                  setClientMenuOpen((open) => !open);
                }}
                className={`inline-flex h-9 max-w-full shrink-0 items-center gap-1.5 rounded-xl border px-2.5 sm:px-3 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  clientMenuOpen
                    ? "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span>Ver todos ({visibleClients.length})</span>
                <ChevronDown
                  className={`size-3.5 transition-transform ${clientMenuOpen ? "rotate-180" : ""}`}
                />
              </button>

            </div>
          )}

          {!onlyMyTasks && (
            <div className="dashboard-team flex min-h-11 min-w-0 flex-1 items-center gap-2 overflow-x-auto py-1.5 border-l border-[var(--border-subtle)] pl-2 sm:pl-3">
              <span className="hidden lg:inline text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] shrink-0">
                Equipo hoy
              </span>
              <button
                type="button"
                aria-label={`Sin asignar (${unassignedActiveCount})`}
                aria-pressed={memberFilter === UNASSIGNED_MEMBER_FILTER}
                title={`Sin asignar (${unassignedActiveCount})`}
                onClick={() => {
                  setOnlyMyTasks(false);
                  setMemberFilter((prev) =>
                    prev === UNASSIGNED_MEMBER_FILTER ? "all" : UNASSIGNED_MEMBER_FILTER
                  );
                }}
                className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-full border border-dashed cursor-pointer transition-colors ${
                  memberFilter === UNASSIGNED_MEMBER_FILTER
                    ? "border-[var(--ui-action-bg,#141413)] bg-[var(--ui-action-bg,#141413)] text-[var(--ui-action-text,#fff)]"
                    : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--text-primary)]"
                }`}
              >
                <UserPlus className="h-4 w-4" />
                <span
                  className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full border border-[var(--bg-canvas)] bg-[var(--text-primary)] px-1 text-[9px] font-extrabold leading-none text-[var(--bg-surface)] tabular-nums"
                >
                  {unassignedActiveCount}
                </span>
              </button>
              <TeamMemberFacepile
                members={members}
                taskCountByMemberId={openTaskCountByMemberId}
                activeMemberId={memberFilter === UNASSIGNED_MEMBER_FILTER ? "all" : memberFilter}
                onToggleMember={(id) => {
                  setOnlyMyTasks(false);
                  setMemberFilter((prev) => (prev === id ? "all" : id));
                }}
              />
            </div>
          )}
          </div>
        </motion.div>

        {/* Bento Grid KPIs — transición tipo Shuffle Stack (variants propagan visible a BentoCard) */}
        {layoutPrefs.stats ? (
        <AnimatePresence mode="wait" initial={false}>
          <motion.section
            key={`${onlyMyTasks}-${memberFilter}-${clientFilter}`}
            initial="hidden"
            animate="visible"
            exit="exit"
            variants={{
              hidden: { opacity: 0, y: 10, scale: 0.985 },
              visible: {
                opacity: 1,
                y: 0,
                scale: 1,
                transition: {
                  duration: 0.16,
                  ease: [0.22, 1, 0.36, 1],
                  staggerChildren: 0.025,
                },
              },
              exit: {
                opacity: 0,
                y: -6,
                scale: 0.985,
                transition: { duration: 0.22, ease: "easeOut" },
              },
            }}
            className="grid grid-cols-1 sm:grid-cols-2 min-[1200px]:grid-cols-2 xl:grid-cols-4 gap-3.5"
        >
          <BentoCard
            palette="amber"
            motif="cross"
            title={`Trabajos (${MONTHS[statsMonth].slice(0, 3)})`}
            value={monthTasks.length}
            subtitle={`${inProgressTasks} en progreso · ${filteredTasks.length} visibles`}
            badge={tasksDelta}
          >
            <div aria-hidden="true" className="flex items-end gap-1.5 h-7 pt-1">
              {[45, 75, 55, 95, 65, 85].map((height, i) => (
                <span
                  key={height}
                  className="dashboard-work flex-1 rounded-full bg-current opacity-80"
                  style={{ height: height + "%", animationDelay: i * 140 + "ms" }}
                />
              ))}
            </div>
          </BentoCard>

          <BentoCard
            palette="accent"
            motif="heart"
            title={`Entregas (${MONTHS[statsMonth].slice(0, 3)})`}
            value={`${monthDone}/${monthTasks.length}`}
            subtitle={`${doneTasks} completadas totales`}
            badge={doneDelta}
          >
            <HeartTrace />
          </BentoCard>

          <BentoCard
            palette="sage"
            motif="triangle"
            title="Clientes activos"
            value={visibleClients.length}
            subtitle="Dossiers al día"
          >
            <div aria-hidden="true" className="flex items-end gap-2 h-7 pb-1">
              {[0, 1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  className="dashboard-client h-2.5 w-2.5 rounded-full bg-current"
                  style={{ animationDelay: 1200 + i * 180 + "ms" }}
                />
              ))}
            </div>
          </BentoCard>

          <BentoCard
            palette="lavender"
            motif="star"
            title="Recursos & SOPs"
            value={activeResources}
            subtitle="Links y guías internas"
          >
            <div aria-hidden="true" className="flex flex-col justify-end gap-1.5 h-7">
              {[78, 95, 52].map((width, i) => (
                <div key={width} className="h-1 w-full rounded-full bg-current/15">
                  <div
                    className="dashboard-resource h-full rounded-full bg-current opacity-80"
                    style={{ width: width + "%", animationDelay: 2400 + i * 220 + "ms" }}
                  />
                </div>
              ))}
            </div>
          </BentoCard>
        </motion.section>
        </AnimatePresence>
        ) : null}

        {layoutPrefs.pool && !onlyMyTasks && memberFilter === "all" && unassignedActiveCount > 0 && (
          <motion.section
            variants={BENTO_ITEM_VARIANTS}
            className="rounded-[22px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                aria-expanded={poolOpen}
                onClick={() => setPoolOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 text-sm font-bold text-[var(--text-primary)] cursor-pointer hover:opacity-80"
              >
                <motion.span
                  animate={{ rotate: poolOpen ? 0 : -90 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="inline-flex text-[var(--text-muted)]"
                >
                  <ChevronDown className="w-4 h-4" />
                </motion.span>
                <span>Pool sin asignar ({unassignedActiveCount})</span>
              </button>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/planner?assignee=unassigned&client=all"
                  className="link-accent-alt inline-flex items-center gap-0.5 text-xs font-semibold"
                >
                  Planificador <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  href="/tasks?assignee=unassigned"
                  className="link-accent-alt inline-flex items-center gap-0.5 text-xs font-semibold"
                >
                  Tareas <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
            <CollapsibleGrid open={poolOpen} innerClassName="transition-opacity duration-[240ms] ease-[cubic-bezier(0.22,1,0.36,1)]">
              <ul className="space-y-1.5 pt-0.5">
                {unassignedActiveTasks.map((task) => {
                  const client = clients.find((c) => c.id === task.clientId);
                  const priorityMeta = TASK_PRIORITY_META[normalizeTaskPriority(task.priority)];
                  return (
                    <li key={task.id}>
                      <div
                        {...edgeLightProps()}
                        className="ui-edge-light ui-row-control ui-selectable-surface relative flex items-center justify-between gap-2 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5"
                      >
                        <div className="relative z-10 min-w-0 flex-1 space-y-0">
                          <div className="flex items-center gap-1 min-w-0">
                            <p className="text-[13px] font-bold text-[var(--text-primary)] truncate leading-tight">
                              {task.title}
                            </p>
                            <TaskTypeBadge task={task} size="sm" />
                            <span
                              className="keep-light inline-flex items-center gap-0.5 rounded-full px-1.5 py-px text-[9px] font-bold shrink-0"
                              style={{ backgroundColor: priorityMeta.bg, color: priorityMeta.fg }}
                            >
                              <span
                                className="w-1 h-1 rounded-full shrink-0"
                                style={{ backgroundColor: priorityMeta.dot }}
                              />
                              {priorityMeta.label}
                            </span>
                          </div>
                          <p className="text-[10px] text-[var(--text-secondary)] truncate leading-tight">
                            {client?.name ?? "Sin cliente"} · {task.category}
                          </p>
                        </div>
                        <div className="relative z-10 flex items-center gap-1 shrink-0">
                          <Link
                            href={buildTasksDeepLink(task.id)}
                            title="Ver tarea"
                            className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2 py-1 text-[10px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                          >
                            Tarea
                          </Link>
                          <Link
                            href={buildPlannerTaskDeepLink(task)}
                            title="Abrir en Planificador"
                            className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2 py-1 text-[10px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                          >
                            Plan
                          </Link>
                          <TakeTaskButton taskId={task.id} assigneeIds={task.assigneeIds} size="compact" />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </CollapsibleGrid>
          </motion.section>
        )}

        {/* KPIs diarios de Meta y cambios de estructura */}
        {layoutPrefs.meta ? (
        <motion.div variants={BENTO_ITEM_VARIANTS}>
          <DashboardMetaChangesCard
            clients={visibleClients}
            clientFilter={clientFilter}
            selectedFlavorId={selectedFlavorId}
            open={metaOpen}
            onOpenChange={setMetaOpen}
          />
        </motion.div>
        ) : null}

        {/* Tareas activas + Detalle lado a lado como una sola pieza, y Producción abajo en un solo bloque */}
        {layoutPrefs.production ? (
        <motion.div
          variants={BENTO_ITEM_VARIANTS}
          className="space-y-5"
        >
          {/* Bloque 1: Tareas activas (izquierda) + Detalle (derecha) unidos como una sola pieza */}
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
              <button
                type="button"
                aria-expanded={tasksOpen}
                onClick={() => setTasksOpen((prev) => !prev)}
                className="inline-flex items-center gap-2 cursor-pointer hover:opacity-80"
              >
                <motion.span
                  animate={{ rotate: tasksOpen ? 0 : -90 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="inline-flex shrink-0 text-[var(--text-muted)]"
                >
                  <ChevronDown className="w-4 h-4" />
                </motion.span>
                <h2 className="font-editorial text-xl font-bold text-[var(--text-primary)]">
                  Tareas activas
                </h2>
                <span className="text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                  {filteredTasks.length}
                </span>
              </button>
              <Link
                href="/tasks"
                className="link-accent-alt text-xs font-semibold inline-flex items-center gap-0.5"
              >
                Ver tablero <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <CollapsibleGrid open={tasksOpen}>
            <div
              key={String(onlyMyTasks) + memberFilter + clientFilter}
              className="scope-results pt-2.5 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-0 items-stretch"
            >
              {(() => {
                const visibleSlice = filteredTasks.slice(0, 6);
                const selectedTask =
                  visibleSlice.find((t) => t.id === selectedTaskId) ?? filteredTasks[0];
                return (
                  <>
                    <ActiveTasksListPanel
                      className="lg:col-span-5 min-w-0"
                      tasks={filteredTasks}
                      selectedTask={selectedTask}
                      onSelect={handleSelectTask}
                    />
                    <TaskInspectorPanel
                      className="lg:col-span-7 min-w-0"
                      selectedTask={selectedTask}
                    />
                  </>
                );
              })()}
            </div>
            </CollapsibleGrid>
          </div>

          {/* Bloque 2: Producción del mes en una sola tarjeta compacta */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-editorial text-xl font-bold text-[var(--text-primary)]">
                Producción de {MONTHS[statsMonth].toLowerCase()}
              </h2>
              <div className="inline-flex items-center gap-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-1">
                <ListboxSelect
                  ariaLabel="Mes de producción"
                  value={statsMonth}
                  triggerClassName="border-transparent hover:bg-[var(--bg-muted)] focus-visible:ring-0 focus-visible:outline-none text-[var(--text-primary)]"
                  onChange={(idx) => setStatsMonth(idx)}
                  options={MONTHS.map((m, idx) => ({ value: idx, label: m }))}
                />
                <ListboxSelect
                  ariaLabel="Año de producción"
                  value={statsYear}
                  mono
                  triggerClassName="border-transparent hover:bg-[var(--bg-muted)] focus-visible:ring-0 focus-visible:outline-none text-[var(--text-primary)]"
                  onChange={(y) => setStatsYear(y)}
                  options={[2025, 2026, 2027].map((y) => ({ value: y, label: String(y) }))}
                />
              </div>
            </div>
            <ProductionSummaryCard
              monthTasks={monthTasks}
              monthLabel={MONTHS[statsMonth]}
              year={statsYear}
            />
          </div>
        </motion.div>
        ) : null}
      </motion.div>

      {/* Calendar Rail (se acomoda suavemente según de qué lado esté la Sidebar) */}
      {layoutPrefs.rail ? (
      <motion.div
        layout
        transition={{ layout: { duration: 0.44, ease: [0.22, 1, 0.36, 1] } }}
        variants={BENTO_ITEM_VARIANTS}
        className={`min-w-0 xl:sticky xl:top-0 xl:self-start ${sidebarSide === "right" ? "xl:order-1" : "xl:order-2"}`}
      >
        <ShowcaseColumn
          tasks={filteredTasks}
          onSelectTask={handleSelectTask}
          onOpenChange={handleShowcaseOpenChange}
          externalOpenSignal={mobileShowcaseSignal}
          onHasItemsChange={setShowcaseHasItems}
        />
      </motion.div>
      ) : null}
      </motion.div>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {clientMenuOpen && clientMenuPos && (
              <motion.div
                ref={clientMenuPanelRef}
                role="listbox"
                aria-label="Seleccionar cliente"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: "easeOut" }}
                style={{
                  position: "fixed",
                  top: clientMenuPos.top,
                  left: clientMenuPos.left,
                  width: clientMenuPos.width,
                  zIndex: 280,
                }}
                className="pointer-events-auto overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[var(--shadow-float)]"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="border-b border-[var(--border-subtle)] p-2">
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5">
                    <Search className="size-3.5 shrink-0 text-[var(--text-muted)]" />
                    <input
                      type="text"
                      value={clientSearch}
                      onChange={(e) => setClientSearch(e.target.value)}
                      placeholder="Buscar cliente..."
                      className="w-full bg-transparent text-xs font-medium text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="max-h-72 overflow-y-auto overscroll-contain touch-pan-y [-webkit-overflow-scrolling:touch] p-1.5 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveClientFilter("all");
                      setClientMenuOpen(false);
                      setClientSearch("");
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold cursor-pointer transition-colors ${
                      selectedClientFilter === "all"
                        ? "bg-[var(--ui-accent-soft)] text-[var(--text-primary)]"
                        : "text-[var(--text-primary)] hover:bg-[var(--ui-hover,var(--bg-muted))]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-[var(--ui-accent-soft)] text-[var(--ui-accent-ink)]">
                        <Layers className="size-3.5" />
                      </span>
                      <span className="truncate">Todos los clientes</span>
                    </span>
                    {selectedClientFilter === "all" && (
                      <Check className="size-3.5 shrink-0 text-[var(--ui-accent-ink)]" />
                    )}
                  </button>
                  {dropdownClients.map((client) => {
                    const palette = CLIENT_PALETTES[client.palette];
                    const isSelected = selectedClientFilter === client.id;
                    return (
                      <button
                        key={client.id}
                        type="button"
                        onClick={() => {
                          setActiveClientFilter(client.id);
                          setClientMenuOpen(false);
                          setClientSearch("");
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold cursor-pointer transition-colors ${
                          isSelected
                            ? "bg-[var(--ui-accent-soft)] text-[var(--text-primary)]"
                            : "text-[var(--text-primary)] hover:bg-[var(--ui-hover,var(--bg-muted))]"
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <span
                            className="keep-light grid size-6 shrink-0 place-items-center rounded-lg text-[10px] font-extrabold text-[#141413]"
                            style={{ backgroundColor: palette.bg }}
                          >
                            {client.name.slice(0, 2).toUpperCase()}
                          </span>
                          <span className="truncate">{client.name}</span>
                        </span>
                        {isSelected && (
                          <Check className="size-3.5 shrink-0 text-[var(--ui-accent-ink)]" />
                        )}
                      </button>
                    );
                  })}
                  {dropdownClients.length === 0 && (
                    <p className="px-3 py-4 text-center text-xs text-[var(--text-muted)]">
                      Sin coincidencias
                    </p>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
