"use client";

import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Layers, Sparkles, UserCheck } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { CLIENT_PALETTES } from "@/lib/types";
import { BENTO_CONTAINER_VARIANTS } from "@/lib/motion/presets";
import { BentoCard } from "@/components/ui/BentoCard";
import { PillFilter } from "@/components/ui/PillFilter";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import { MasterDetailList } from "./MasterDetailList";
import { TodayRightRail } from "./TodayRightRail";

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
    onlyMyTasks,
    setOnlyMyTasks,
    searchQuery,
  } = useAppStore();
  const [memberFilter, setMemberFilter] = useState<string | "all">("all");

  const archivedClientIds = useMemo(
    () => new Set(clients.filter((client) => client.archivedAt).map((client) => client.id)),
    [clients]
  );
  const visibleClients = clients.filter((client) => !client.archivedAt);
  const clientFilter =
    activeClientFilter !== "all" && archivedClientIds.has(activeClientFilter) ? "all" : activeClientFilter;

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
        memberFilter === "all" || t.assigneeIds.includes(memberFilter);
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

  useEffect(() => {
    const timer = setTimeout(() => {
      setGreeting(getTimeGreeting());
      setPromptIndex(Math.floor(Math.random() * 4));
    }, 0);
    return () => clearTimeout(timer);
  }, []);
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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-8 xl:col-span-9 space-y-5">
        {/* Saludo Editorial Dinámico + Prompt Asistente */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-editorial text-2xl md:text-3xl font-bold tracking-tight text-[#141413]">
              {greeting}, {currentUser?.name ?? "Equipo"}
            </h1>
            <div className="mt-1.5 inline-flex items-center gap-2 rounded-full bg-white border border-[#E6E2D8] px-3.5 py-1 shadow-2xs">
              <Sparkles className="w-3.5 h-3.5 text-[#EC4899] shrink-0" />
              <span className="text-xs font-semibold text-[#141413]">
                {activePrompt}
              </span>
            </div>
          </div>

          {/* Toggle Mis Tareas / Todo el Equipo con conteo exacto */}
          <div className="inline-flex items-center rounded-xl bg-white border border-[#E6E2D8] p-1">
            <button
              type="button"
              onClick={() => setOnlyMyTasks(false)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                !onlyMyTasks
                  ? "bg-[#141413] text-white"
                  : "text-[#5C5A55] hover:text-[#141413]"
              }`}
            >
              Todo el equipo ({tasks.length})
            </button>
            <button
              type="button"
              onClick={() => setOnlyMyTasks(true)}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                onlyMyTasks
                  ? "bg-[#141413] text-white"
                  : "text-[#5C5A55] hover:text-[#141413]"
              }`}
            >
              <UserCheck className="w-3 h-3" />
              Mis tareas (
              {currentUser
                ? tasks.filter((t) => t.assigneeIds.includes(currentUser.id)).length
                : 0}
              )
            </button>
          </div>
        </div>

        {/* Tira de Filtros Pill por Cliente */}
        <div className="flex flex-wrap items-center gap-2 pb-1">
          <PillFilter
            label="Todos los clientes"
            active={clientFilter === "all"}
            iconBg="#FAD4C0"
            icon={<Layers className="w-3.5 h-3.5" />}
            onClick={() => setActiveClientFilter("all")}
          />
          {visibleClients.map((client) => {
            const palette = CLIENT_PALETTES[client.palette];
            return (
              <PillFilter
                key={client.id}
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
            );
          })}
        </div>

        {/* Pulso del Equipo Hoy (carga y filtro rápido por integrante) */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#9A968E] mr-1">
            Equipo hoy:
          </span>
          {members.map((m) => {
            const count = tasks.filter(
              (t) =>
                t.assigneeIds.includes(m.id) &&
                t.status !== "completada" &&
                t.status !== "descartada"
            ).length;
            const active = memberFilter === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() =>
                  setMemberFilter((prev) => (prev === m.id ? "all" : m.id))
                }
                className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? "bg-[#141413] text-white border-[#141413]"
                    : "bg-white border-[#E6E2D8] text-[#141413] hover:border-[#141413]"
                }`}
              >
                <ProfileAvatar icon={m.icon} color={m.color} avatarUrl={m.avatarUrl} size="xs" />
                <span>{m.name}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                    active ? "bg-white/20 text-white" : "bg-[#F2EFE9] text-[#5C5A55]"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Bento Grid KPIs */}
        <motion.section
          variants={BENTO_CONTAINER_VARIANTS}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5"
        >
          <BentoCard
            palette="amber"
            motif="cross"
            title="Tareas visibles"
            value={filteredTasks.length}
            subtitle={`${inProgressTasks} en progreso hoy`}
            badge="+13%"
          >
            <div className="flex items-end gap-1.5 h-7 pt-1">
              {[45, 75, 55, 95, 65, 85].map((h, i) => (
                <motion.span
                  key={i}
                  animate={{
                    scaleY: [1, 0.72, 1],
                  }}
                  transition={{
                    duration: 2.6,
                    delay: i * 0.25,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  style={{ height: `${h}%`, transformOrigin: "bottom" }}
                  className="flex-1 rounded-full bg-[#141413]/75"
                />
              ))}
            </div>
          </BentoCard>

          <BentoCard
            palette="rose"
            motif="heart"
            title="Entregas semana"
            value={`${doneTasks}/${filteredTasks.length || 1}`}
            subtitle="Completadas"
            badge="En meta"
          >
            <svg viewBox="0 0 120 28" className="w-full h-7 overflow-visible">
              <motion.path
                d="M2 22 C 20 8, 35 24, 52 12 C 68 2, 85 18, 118 6"
                fill="none"
                stroke="#141413"
                strokeWidth="2.4"
                strokeLinecap="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 1.1, ease: "easeOut" }}
              />
              <motion.circle
                cx="118"
                cy="6"
                r="3.5"
                fill="#141413"
                animate={{ r: [3.5, 5, 3.5] }}
                transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
              />
            </svg>
          </BentoCard>

          <BentoCard
            palette="sage"
            motif="triangle"
            title="Clientes activos"
            value={clients.length}
            subtitle="Dossiers al día"
          />

          <BentoCard
            palette="lavender"
            motif="star"
            title="Recursos & Equipo"
            value={activeResources}
            subtitle="Links y herramientas"
          />
        </motion.section>

        {/* Lista Master-Detail acoplada */}
        <MasterDetailList
          tasks={filteredTasks}
          selectedId={selectedTaskId}
          onSelect={setSelectedTaskId}
        />
      </div>

      {/* Right Rail */}
      <div className="lg:col-span-4 xl:col-span-3">
        <TodayRightRail tasks={filteredTasks} />
      </div>
    </div>
  );
}
