"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, animate, motion, useMotionValue } from "framer-motion";
import Link from "next/link";
import { ArrowUpRight, Layers, Sparkles, UserCheck, UserPlus } from "lucide-react";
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
  MOTION_EASING,
} from "@/lib/motion/presets";
import { BentoCard } from "@/components/ui/BentoCard";
import { PillFilter } from "@/components/ui/PillFilter";
import {
  DistribucionProduccionCard,
  PublicacionesPorPlataformaCard,
} from "./DashboardAnalytics";
import { TeamMemberFacepile } from "./TeamMemberFacepile";
import {
  ActiveTasksListPanel,
  TaskInspectorPanel,
} from "./MasterDetailList";
import { TodayRightRail } from "./TodayRightRail";
import { TakeTaskButton } from "@/components/tasks/TakeTaskButton";
import { trackButtonEdge } from "@/lib/trackButtonEdge";
import {
  countUnassignedActiveTasks,
  isTaskUnassigned,
  UNASSIGNED_MEMBER_FILTER,
  type DashboardMemberFilter,
} from "@/lib/taskAssignees";

const HEART_LINE = "M2 20 C 20 6, 35 22, 52 10 C 68 2, 85 16, 118 6";

function HeartTrace() {
  const progress = useMotionValue(0);

  useEffect(() => {
    const controls = animate(progress, [0, 1, 0], {
      duration: 7.2,
      repeat: Infinity,
      ease: "easeInOut",
    });
    return () => controls.stop();
  }, [progress]);

  return (
    <svg viewBox="0 0 120 28" className="w-full h-7 overflow-visible" aria-hidden>
      <path
        d={HEART_LINE}
        fill="none"
        stroke="#141413"
        strokeWidth={2.4}
        strokeLinecap="butt"
        strokeOpacity={0.2}
      />
      <motion.path
        d={HEART_LINE}
        fill="none"
        stroke="#141413"
        strokeWidth={2.4}
        strokeLinecap="butt"
        strokeLinejoin="round"
        style={{ pathLength: progress }}
      />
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
  const [memberFilter, setMemberFilter] = useState<DashboardMemberFilter>("all");
  const [showAllClientPills, setShowAllClientPills] = useState(false);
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
        memberFilter === "all"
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
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: 0.08 } },
      }}
      className="grid min-w-0 grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(22rem,27rem)] gap-5 items-start"
    >
      <motion.div
        variants={{
          hidden: {},
          visible: { transition: { staggerChildren: 0.07 } },
        }}
        className="min-w-0 space-y-5"
      >
        {/* Saludo Editorial Dinámico + Prompt Asistente */}
        <motion.div
          variants={BENTO_ITEM_VARIANTS}
          className="flex flex-wrap items-end justify-between gap-3"
        >
          <div>
            <h1 className="font-editorial text-2xl md:text-3xl font-bold tracking-tight text-[#141413]">
              {greeting}, {currentUser?.name ?? "Equipo"}
            </h1>
            <AnimatePresence mode="wait">
              <motion.div
                key={activePrompt}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2 }}
                className="mt-1.5 inline-flex items-center gap-2 rounded-full bg-white border border-[#E6E2D8] px-3.5 py-1 shadow-2xs"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent-brand-alt)] shrink-0" />
                <span className="text-xs font-semibold text-[#141413]">
                  {activePrompt}
                </span>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Toggle Mis Tareas / Todo el Equipo con píldora animada */}
          <div className="inline-flex items-center rounded-xl bg-white border border-[#E6E2D8] p-1">
            <button
              type="button"
              onClick={() => setOnlyMyTasks(false)}
              aria-pressed={!onlyMyTasks}
              className="ui-option inline-flex min-h-8 items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer"
            >
              <span className="relative z-10">Todo el equipo ({activeTasks.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setOnlyMyTasks(true)}
              aria-pressed={onlyMyTasks}
              className="ui-option inline-flex min-h-8 items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer"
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
          </div>
        </motion.div>

        {/* Tira de Filtros Pill por Cliente */}
        <motion.div
          variants={BENTO_CONTAINER_VARIANTS}
          className="flex flex-wrap items-center gap-2 pb-1"
        >
          <motion.div variants={BENTO_ITEM_VARIANTS}>
          <PillFilter
            label="Todos los clientes"
            active={clientFilter === "all"}
            iconBg="#FAD4C0"
            icon={<Layers className="w-3.5 h-3.5" />}
            onClick={() => setActiveClientFilter("all")}
          />
          </motion.div>
          {displayedClientPills.map((client) => {
            const palette = CLIENT_PALETTES[client.palette];
            return (
              <motion.div key={client.id} variants={BENTO_ITEM_VARIANTS}>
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
              className="rounded-full border border-[#E6E2D8] bg-white hover:border-[#141413] px-3 py-1.5 text-xs font-bold text-[#5C5A55] hover:text-[#141413] cursor-pointer transition-colors"
            >
              {showAllClientPills
                ? "Mostrar menos"
                : `Ver todos (${visibleClients.length})`}
            </button>
          )}
        </motion.div>

        {/* Pulso del Equipo Hoy (carga y filtro rápido por integrante) */}
        <motion.div
          variants={BENTO_CONTAINER_VARIANTS}
          className="flex flex-wrap items-center gap-3"
        >
          <motion.span
            variants={BENTO_ITEM_VARIANTS}
            className="text-[11px] font-bold uppercase tracking-wider text-[#9A968E] shrink-0"
          >
            Equipo hoy:
          </motion.span>
          <motion.div variants={BENTO_ITEM_VARIANTS} className="flex flex-wrap items-center gap-2 min-w-0">
            <button
              type="button"
              aria-pressed={memberFilter === UNASSIGNED_MEMBER_FILTER}
              onClick={() => {
                setOnlyMyTasks(false);
                setMemberFilter((prev) =>
                  prev === UNASSIGNED_MEMBER_FILTER ? "all" : UNASSIGNED_MEMBER_FILTER
                );
              }}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                memberFilter === UNASSIGNED_MEMBER_FILTER
                  ? "border-[#141413] bg-[#141413] text-white"
                  : "border-[#E6E2D8] bg-white text-[#141413] hover:border-[#141413]"
              }`}
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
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
          </motion.div>
        </motion.div>

        {/* Bento Grid KPIs */}
        <motion.section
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
            <div className="flex items-end gap-1.5 h-7 pt-1">
              {[45, 75, 55, 95, 65, 85].map((h, i) => (
                <motion.span
                  key={i}
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: 1 }}
                  transition={{
                    duration: 0.45,
                    delay: 0.12 + i * 0.05,
                    ease: MOTION_EASING.editorial,
                  }}
                  style={{ height: `${h}%`, transformOrigin: "bottom" }}
                  className="flex-1"
                >
                  <motion.span
                    animate={{ scaleY: [1, 0.9, 1] }}
                    transition={{
                      duration: 3.6,
                      delay: 0.7 + i * 0.16,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                    style={{ transformOrigin: "bottom" }}
                    className="block h-full w-full rounded-full bg-[#141413]/75"
                  />
                </motion.span>
              ))}
            </div>
          </BentoCard>

          <BentoCard
            palette="rose"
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
            <div className="flex items-end gap-2 h-7 pt-1">
              {[0, 1, 2, 3, 4].map((i) => (
                <motion.span
                  key={i}
                  className="h-2.5 w-2.5 rounded-full bg-[#141413]/80"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: [0.3, 1, 0.3], y: [2, -2, 2] }}
                  transition={{
                    duration: 2.8,
                    delay: 0.2 + i * 0.28,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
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
            <div className="flex flex-col justify-end gap-1.5 h-7 pt-1">
              {[78, 100, 52].map((width, i) => (
                <div key={width} className="h-1.5 w-full rounded-full bg-[#141413]/12 overflow-hidden">
                  <motion.div
                    className="h-full rounded-full bg-[#141413]/70"
                    initial={{ width: 0 }}
                    animate={{ width: ["18%", `${width}%`, "18%"] }}
                    transition={{
                      duration: 4.4,
                      delay: 0.25 + i * 0.35,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                  />
                </div>
              ))}
            </div>
          </BentoCard>
        </motion.section>

        {unassignedActiveCount > 0 && (
          <motion.section
            variants={BENTO_ITEM_VARIANTS}
            className="rounded-[22px] border border-[var(--border-subtle)] border-l-4 border-l-[var(--accent-brand-alt)] bg-[var(--bg-surface)] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Pool sin asignar ({unassignedActiveCount})
              </h3>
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
            <ul className="max-h-[340px] space-y-2 overflow-y-auto overscroll-y-contain pr-1">
              {unassignedActiveTasks.map((task) => {
                const client = clients.find((c) => c.id === task.clientId);
                const priorityMeta = TASK_PRIORITY_META[normalizeTaskPriority(task.priority)];
                return (
                  <li key={task.id}>
                    <div
                      onPointerMove={trackButtonEdge}
                      className="ui-edge-light ui-row-control ui-selectable-surface relative flex flex-wrap items-center justify-between gap-2 overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5"
                    >
                    <div className="relative z-10 min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <p className="text-sm font-bold text-[var(--text-primary)] truncate">{task.title}</p>
                        <TaskTypeBadge task={task} size="sm" />
                        <span
                          className="keep-light inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold shrink-0"
                          style={{ backgroundColor: priorityMeta.bg, color: priorityMeta.fg }}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: priorityMeta.dot }}
                          />
                          {priorityMeta.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">
                        {client?.name ?? "Sin cliente"} · {task.category}
                      </p>
                    </div>
                    <div className="relative z-10 shrink-0">
                      <TakeTaskButton taskId={task.id} assigneeIds={task.assigneeIds} size="compact" />
                    </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </motion.section>
        )}

        {/* Selector de mes + Analítica de producción mensual */}
        <motion.div
          variants={BENTO_ITEM_VARIANTS}
          className="space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#9A968E]">
              Producción del mes
            </span>
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E6E2D8] px-2 py-1">
              <select
                value={statsMonth}
                onChange={(e) => setStatsMonth(Number(e.target.value))}
                className="bg-transparent text-xs font-bold focus:outline-none cursor-pointer"
              >
                {MONTHS.map((m, idx) => (
                  <option key={m} value={idx}>
                    {m}
                  </option>
                ))}
              </select>
              <select
                value={statsYear}
                onChange={(e) => setStatsYear(Number(e.target.value))}
                className="bg-transparent text-xs font-bold font-mono focus:outline-none cursor-pointer"
              >
                {[2025, 2026, 2027].map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-2 gap-3.5 xl:gap-4 items-stretch">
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

      {/* Right Rail */}
      <motion.div variants={BENTO_ITEM_VARIANTS} className="min-w-0">
        <TodayRightRail tasks={filteredTasks} onSelectTask={setSelectedTaskId} />
      </motion.div>
    </motion.div>
  );
}
