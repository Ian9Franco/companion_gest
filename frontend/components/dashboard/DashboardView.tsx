"use client";

import { SlidingGroup } from "@/components/ui/SlidingGroup";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, Layers, Lightbulb, Plus, UserCheck, UserPlus } from "lucide-react";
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
import {
  DistribucionProduccionCard,
  PublicacionesPorPlataformaCard,
} from "./DashboardAnalytics";
import { TeamMemberFacepile } from "./TeamMemberFacepile";
import { ActiveTasksListPanel, TaskInspectorPanel } from "./MasterDetailList";
import { TodayRightRail } from "./TodayRightRail";
import { DashboardMetaChangesCard } from "./DashboardMetaChangesCard";
import { DashboardDriveFoldersCard } from "./DashboardDriveFoldersCard";
import { EdgeLightButton } from "@/components/ui/EdgeLight";
import { useSidebarSide } from "@/lib/sidebarDock";
import { TakeTaskButton } from "@/components/tasks/TakeTaskButton";
import { trackButtonEdge } from "@/lib/trackButtonEdge";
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
    setNewModalOpen,
  } = useAppStore();
  const [sidebarSide] = useSidebarSide();
  const [memberFilter, setMemberFilter] = useState<DashboardMemberFilter>("all");
  const [showAllClientPills, setShowAllClientPills] = useState(false);
  const [poolOpen, setPoolOpen] = useState(false);
  const [statsMonth, setStatsMonth] = useState(11);
  const [statsYear, setStatsYear] = useState(2026);

  const archivedClientIds = useMemo(
    () => new Set(clients.filter((client) => client.archivedAt).map((client) => client.id)),
    [clients]
  );
  const visibleClients = useMemo(
    () => clients.filter((client) => !client.archivedAt),
    [clients]
  );
  const clientFilter =
    activeClientFilter !== "all" && archivedClientIds.has(activeClientFilter) ? "all" : activeClientFilter;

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

  const displayedClientPills = useMemo(() => {
    if (showAllClientPills || orderedVisibleClients.length <= 5) return orderedVisibleClients;
    const base = orderedVisibleClients.slice(0, 5);
    if (clientFilter !== "all" && !base.some((c) => c.id === clientFilter)) {
      const selected = orderedVisibleClients.find((c) => c.id === clientFilter);
      if (selected) return [...base, selected];
    }
    return base;
  }, [orderedVisibleClients, showAllClientPills, clientFilter]);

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
        {/* Saludo Editorial Dinámico + Equipo hoy al costado */}
        <motion.div
          variants={BENTO_ITEM_VARIANTS}
          className="flex flex-wrap items-start justify-between gap-4"
        >
          <div className="min-w-0 flex-[1_1_18rem]">
            <h1 className="font-editorial text-2xl md:text-3xl font-bold tracking-tight text-[#141413]">
              {greeting}, {currentUser?.name ?? "Equipo"}
            </h1>
            <div className="min-h-11" onMouseEnter={() => setPausedPrompt(true)} onMouseLeave={() => setPausedPrompt(false)}>
            <AnimatePresence mode="wait">
              <motion.div
                key={activePrompt}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2 }}
                className="mt-2 flex items-center gap-2 text-[var(--text-secondary)]"
              >
                <motion.span aria-hidden initial={{ rotate: -20, scale: 0.8 }}
                  animate={{ rotate: [ -20, 9, 0 ], scale: [0.8, 1.12, 1] }}
                  transition={{ duration: 0.48, ease: "easeOut" }} className="shrink-0 text-[var(--ui-accent-ink)]">
                  <Lightbulb className="size-4" />
                </motion.span>
                <span className="line-clamp-2 text-[13px] font-medium leading-snug" title={activePrompt}>
                  {activePrompt}
                </span>
              </motion.div>
            </AnimatePresence>
            </div>
          </div>

          <div className="flex w-full min-w-0 flex-col items-stretch gap-2.5 md:w-auto md:items-end">
            {/* Toggle Mis Tareas / Todo el Equipo + Nueva Tarea */}
            <div className="flex w-full flex-col gap-2 min-[420px]:flex-row min-[420px]:flex-wrap min-[420px]:items-center md:w-auto md:justify-end md:gap-2.5">
              <SlidingGroup className="inline-flex w-full min-[420px]:w-auto max-w-full items-center rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-1 shadow-[var(--shadow-card)]">
                <button
                  type="button"
                  onClick={() => { setMemberFilter("all"); setOnlyMyTasks(false); }}
                  aria-pressed={!onlyMyTasks}
                  className="ui-option inline-flex min-h-8 items-center gap-1 rounded-lg px-2 sm:px-3 py-1.5 text-xs font-bold cursor-pointer"
                >
                  <span className="relative z-10">Todo el equipo ({activeTasks.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setMemberFilter("all"); setOnlyMyTasks(true); }}
                  aria-pressed={onlyMyTasks}
                  className="ui-option inline-flex min-h-8 items-center gap-1 rounded-lg px-2 sm:px-3 py-1.5 text-xs font-bold cursor-pointer"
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

              <EdgeLightButton
                type="button"
                variant="action"
                className="w-full min-[420px]:w-auto justify-center"
                onClick={() => setNewModalOpen(true)}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nueva tarea</span>
              </EdgeLightButton>
            </div>

            {/* Pulso del Equipo Hoy al costado del saludo */}
            <div className="dashboard-team flex w-full min-w-0 flex-wrap items-center justify-start gap-x-2 gap-y-2 md:justify-end">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)] shrink-0">
                Equipo hoy
              </span>
              <button
                type="button"
                aria-pressed={memberFilter === UNASSIGNED_MEMBER_FILTER}
                onClick={() => {
                  setOnlyMyTasks(false);
                  setMemberFilter((prev) =>
                    prev === UNASSIGNED_MEMBER_FILTER ? "all" : UNASSIGNED_MEMBER_FILTER
                  );
                }}
                className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold cursor-pointer transition-colors ${
                  memberFilter === UNASSIGNED_MEMBER_FILTER
                    ? "border-[#141413] bg-[#141413] text-white"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                }`}
              >
                <UserPlus className="w-3 h-3 shrink-0" />
                <span>Sin asignar</span>
                <span className="tabular-nums opacity-90">({unassignedActiveCount})</span>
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
          </div>
        </motion.div>

        {/* Tira de Filtros Pill por Cliente */}
        <motion.div
          variants={BENTO_CONTAINER_VARIANTS}
          className="client-pill-strip flex flex-nowrap items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1 md:mx-0 md:px-0 md:flex-wrap md:overflow-visible"
        >
          <motion.div variants={BENTO_ITEM_VARIANTS} className="shrink-0">
          <PillFilter
            label="Todos los clientes"
            active={clientFilter === "all"}
            iconBg="var(--ui-accent-soft)"
            icon={<Layers className="w-3.5 h-3.5" />}
            onClick={() => setActiveClientFilter("all")}
          />
          </motion.div>
          {displayedClientPills.map((client) => {
            const palette = CLIENT_PALETTES[client.palette];
            return (
              <motion.div key={client.id} variants={BENTO_ITEM_VARIANTS} className="shrink-0">
              <PillFilter
                label={client.name}
                active={clientFilter === client.id}
                iconBg={palette.bg}
                icon={
                  <span className="text-[10px] font-extrabold">
                    {client.name.slice(0, 2).toUpperCase()}
                  </span>
                }
                onClick={() => setActiveClientFilter(client.id)}
              />
              </motion.div>
            );
          })}
          {visibleClients.length > 5 && (
            <button
              type="button"
              onClick={() => setShowAllClientPills((prev) => !prev)}
              className="shrink-0 rounded-xl px-3 py-2.5 text-xs font-bold text-[var(--text-secondary)] hover:bg-[var(--ui-accent-soft)] hover:text-[var(--text-primary)] cursor-pointer transition-colors whitespace-nowrap"
            >
              {showAllClientPills
                ? "Mostrar menos"
                : `Ver todos (${visibleClients.length})`}
            </button>
          )}
        </motion.div>

        {/* Bento Grid KPIs */}
        <motion.section key={String(onlyMyTasks) + memberFilter + clientFilter}
          initial="hidden" animate="visible"
          variants={BENTO_CONTAINER_VARIANTS}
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

        {!onlyMyTasks && memberFilter === "all" && unassignedActiveCount > 0 && (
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
                        onPointerMove={trackButtonEdge}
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

        {/* Showcase V2 de Carpetas y Espacios de Google Drive */}
        <motion.div variants={BENTO_ITEM_VARIANTS}>
          <DashboardDriveFoldersCard tasks={filteredTasks} />
        </motion.div>

        {/* Cambios registrados hoy en Meta Ads */}
        <motion.div variants={BENTO_ITEM_VARIANTS}>
          <DashboardMetaChangesCard
            clients={visibleClients}
            clientFilter={clientFilter}
            selectedFlavorId={selectedFlavorId}
          />
        </motion.div>

        {/* Selector de mes + Analítica de producción mensual e Inspector de tarea */}
        <motion.div
          variants={BENTO_ITEM_VARIANTS}
          className="space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Producción del mes & detalle de tarea
            </span>
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5 py-1">
              <select
                value={statsMonth}
                onChange={(e) => setStatsMonth(Number(e.target.value))}
                className="bg-transparent text-xs font-bold text-[var(--text-primary)] focus:outline-none cursor-pointer"
              >
                {MONTHS.map((m, idx) => (
                  <option key={m} value={idx} className="bg-white text-[#141413]">
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={statsYear}
                onChange={(e) => setStatsYear(Number(e.target.value))}
                className="bg-transparent text-xs font-bold font-mono text-[var(--text-primary)] focus:outline-none cursor-pointer"
              >
                {[2025, 2026, 2027].map((y) => (
                  <option key={y} value={y} className="bg-white text-[#141413]">
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div
            key={String(onlyMyTasks) + memberFilter + clientFilter}
            className="scope-results grid grid-cols-1 md:grid-cols-2 gap-3.5 xl:gap-4 items-stretch"
          >
            <PublicacionesPorPlataformaCard
              className="order-1 xl:order-1 min-w-0"
              monthTasks={monthTasks}
              monthLabel={MONTHS[statsMonth]}
              year={statsYear}
            />
            <TaskInspectorPanel
              className="order-4 xl:order-2 min-w-0"
              selectedTask={
                filteredTasks.find((t) => t.id === selectedTaskId) ?? filteredTasks[0]
              }
            />
            <DistribucionProduccionCard
              className="order-2 xl:order-3 min-w-0"
              monthTasks={monthTasks}
              monthLabel={MONTHS[statsMonth]}
              year={statsYear}
            />
            <ActiveTasksListPanel
              className="order-3 xl:order-4 min-w-0"
              tasks={filteredTasks}
              selectedTask={
                filteredTasks.find((t) => t.id === selectedTaskId) ?? filteredTasks[0]
              }
              onSelect={setSelectedTaskId}
            />
          </div>
        </motion.div>
      </motion.div>

      {/* Calendar Rail (se acomoda suavemente según de qué lado esté la Sidebar) */}
      <motion.div
        layout
        transition={{ layout: { duration: 0.44, ease: [0.22, 1, 0.36, 1] } }}
        variants={BENTO_ITEM_VARIANTS}
        className={`min-w-0 ${sidebarSide === "right" ? "xl:order-1" : "xl:order-2"}`}
      >
        <TodayRightRail tasks={filteredTasks} onSelectTask={setSelectedTaskId} />
      </motion.div>
      </motion.div>
    </div>
  );
}
