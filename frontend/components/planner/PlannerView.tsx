"use client";

import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileDown,
  Search,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import { CLIENT_PALETTES } from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { ClientAgendaPlanner } from "./ClientAgendaPlanner";
import { WeekGrid } from "./WeekGrid";
import { MonthGrid } from "./MonthGrid";
import { UpcomingInspector } from "./UpcomingInspector";
import { MonthlyReportModal } from "./MonthlyReportModal";

type PlannerMode = "agenda" | "week" | "month";

const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const YEARS = [2025, 2026, 2027];

const MODES: { id: PlannerMode; label: string }[] = [
  { id: "agenda", label: "Agenda Visual" },
  { id: "week", label: "Semana (Drag & Drop)" },
  { id: "month", label: "Mes (Drag & Drop)" },
];

/**
 * Planificador dedicado POR CLIENTE con selector buscable escalable,
 * Drag & Drop entre fechas, cambio de mes/año y generador de Informe PDF.
 */
export function PlannerView() {
  const { clients, tasks, searchQuery } = useAppStore();
  const [selectedClientId, setSelectedClientId] = useState<string>("all");
  const [clientDropdownOpen, setClientDropdownOpen] = useState(false);
  const [clientSearch, setClientSearch] = useState("");
  const [month, setMonth] = useState(11);
  const [year, setYear] = useState(2026);

  useEffect(() => {
    const timer = setTimeout(() => {
      const now = new Date();
      setMonth(now.getMonth());
      setYear(now.getFullYear());
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  const [mode, setMode] = useState<PlannerMode>("agenda");
  const [reportOpen, setReportOpen] = useState(false);

  const activeClients = clients.filter((client) => !client.archivedAt);
  const isAllClients = selectedClientId === "all";
  const selectedClient = isAllClients
    ? undefined
    : activeClients.find((c) => c.id === selectedClientId) ?? activeClients[0];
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

  const clientMonthTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (t.status === "finalizada") return false;
      if (t.clientId && archivedClientIds.has(t.clientId)) return false;
      const matchClient = isAllClients
        ? true
        : Boolean(selectedClient && t.clientId === selectedClient.id);
      const matchPeriod = t.planMonth === month && t.planYear === year;
      const matchQ =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.contentType.toLowerCase().includes(q);
      return matchClient && matchPeriod && matchQ;
    });
  }, [tasks, isAllClients, selectedClient, archivedClientIds, month, year, searchQuery]);

  const [selectedId, setSelectedId] = useState(
    clientMonthTasks[0]?.id ?? "t1"
  );
  const [pickerDay, setPickerDay] = useState<number | null>(null);
  const selectedTask =
    clientMonthTasks.find((t) => t.id === selectedId) ?? clientMonthTasks[0];
  const dayTasksForPicker =
    pickerDay != null
      ? clientMonthTasks.filter((t) => t.planDay === pickerDay)
      : [];

  const prevMonth = () => {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const pubCount = clientMonthTasks.reduce(
    (sum, t) => sum + (t.pubCount ?? (t.platforms.length > 0 ? 1 : 0)),
    0
  );
  const designCount = clientMonthTasks.reduce(
    (sum, t) =>
      sum +
      (t.disCount ??
        (t.contentType === "Flyer" ||
        t.contentType === "Diseño" ||
        t.contentType === "Carrusel"
          ? 1
          : 0)),
    0
  );
  const videoCount = clientMonthTasks.reduce(
    (sum, t) => sum + (t.vidCount ?? (t.contentType === "Video" ? 1 : 0)),
    0
  );
  const doneCount = clientMonthTasks.filter(
    (t) => t.status === "completada"
  ).length;

  const clientPalette = selectedClient
    ? CLIENT_PALETTES[selectedClient.palette]
    : CLIENT_PALETTES.rose;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-editorial text-2xl md:text-3xl font-bold text-[#141413]">
            Planificador
          </h1>

          {/* Selector de Cliente Escalable (Dropdown con búsqueda interna) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setClientDropdownOpen((o) => !o)}
              className="inline-flex items-center gap-2.5 rounded-xl bg-white border border-[#E6E2D8] hover:border-[#141413] px-3.5 py-2 text-xs font-bold shadow-2xs cursor-pointer"
            >
              <span
                className="w-3 h-3 rounded-sm shrink-0"
                style={{ backgroundColor: isAllClients ? "#141413" : clientPalette.bg }}
              />
              <span>{isAllClients ? "Todos los clientes" : (selectedClient?.name ?? "Elegir cliente")}</span>
              {!isAllClients && selectedClient && (
                <span className="text-[10px] font-semibold text-[#9A968E]">
                  ({selectedClient.industryCategory})
                </span>
              )}
              <ChevronDown className="w-3.5 h-3.5 text-[#5C5A55]" />
            </button>

            <AnimatePresence>
              {clientDropdownOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 4 }}
                  transition={MOTION_SPRINGS.snappy}
                  className="absolute left-0 mt-1.5 w-72 rounded-2xl bg-white border border-[#E6E2D8] p-2.5 shadow-[var(--shadow-float)] z-40 space-y-2"
                >
                  <div className="flex items-center gap-2 rounded-xl bg-[var(--bg-canvas)] border border-[#E6E2D8] px-2.5 py-1.5">
                    <Search className="w-3.5 h-3.5 text-[#9A968E]" />
                    <input
                      type="text"
                      autoFocus
                      value={clientSearch}
                      onChange={(e) => setClientSearch(e.target.value)}
                      placeholder="Buscar cliente o rubro..."
                      className="w-full bg-transparent text-xs focus:outline-none"
                    />
                  </div>
                  <div className="max-h-56 overflow-y-auto space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedClientId("all");
                        setClientDropdownOpen(false);
                        setClientSearch("");
                      }}
                      className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold cursor-pointer ${
                        isAllClients
                          ? "bg-[#141413] text-white"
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
                          onClick={() => {
                            setSelectedClientId(c.id);
                            setClientDropdownOpen(false);
                            setClientSearch("");
                          }}
                          className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold cursor-pointer ${
                            active
                              ? "bg-[#141413] text-white"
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
                          <span className="text-[10px] opacity-65 shrink-0">
                            {c.industryCategory}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Mes/Año + PDF */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-xl bg-white border border-[#E6E2D8] p-1">
            <button
              type="button"
              onClick={prevMonth}
              className="w-7 h-7 rounded-lg hover:bg-[var(--bg-canvas-alt)] flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="bg-transparent text-xs font-bold px-1 focus:outline-none cursor-pointer"
            >
              {MONTHS.map((m, idx) => (
                <option key={m} value={idx}>
                  {m}
                </option>
              ))}
            </select>
            <select
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="bg-transparent text-xs font-bold font-mono px-1 focus:outline-none cursor-pointer"
            >
              {YEARS.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={nextMonth}
              className="w-7 h-7 rounded-lg hover:bg-[var(--bg-canvas-alt)] flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FCE694] hover:bg-[#EED06B] text-[#452E04] px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Informe PDF</span>
          </button>
        </div>
      </div>

      {/* Contadores + Selector de Vista */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <span className="rounded-lg bg-[#DBEAFE] text-[#1E3A8A] border border-[#BFDBFE] px-3 py-1.5 tabular-nums">
            PUB: {pubCount}
          </span>
          <span className="rounded-lg bg-[#FCE7F3] text-[#831843] border border-[#FBCFE8] px-3 py-1.5 tabular-nums">
            DIS: {designCount}
          </span>
          <span className="rounded-lg bg-[#FEF3C7] text-[#78350F] border border-[#FDE68A] px-3 py-1.5 tabular-nums">
            VID: {videoCount}
          </span>
          <span className="rounded-lg bg-white border border-[#E6E2D8] px-3 py-1.5 tabular-nums">
            Completadas: {doneCount}/{clientMonthTasks.length}
          </span>
        </div>

        <div className="inline-flex items-center rounded-xl bg-white border border-[#E6E2D8] p-1">
          {MODES.map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`relative rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  active ? "text-white" : "text-[#5C5A55] hover:text-[#141413]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="planner-mode-tab"
                    transition={MOTION_SPRINGS.snappy}
                    className="absolute inset-0 rounded-lg bg-[#141413]"
                  />
                )}
                <span className="relative z-10">{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {!isAllClients && !selectedClient ? (
          <div className="rounded-2xl bg-white border border-[#E6E2D8] p-8 text-center space-y-2 shadow-[var(--shadow-card)]">
            <p className="font-editorial text-lg font-bold text-[#141413]">
              Todavía no hay clientes activos
            </p>
            <p className="text-xs text-[#5C5A55]">
              Creá un cliente en la sección Clientes o cambiá a «Todos los clientes» para planificar tareas internas.
            </p>
          </div>
        ) : (
        <motion.div
          key={`${mode}-${isAllClients ? "all" : selectedClient?.id}-${month}-${year}`}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18 }}
        >
          {mode === "agenda" && (
            <ClientAgendaPlanner
              clientId={selectedClient?.id ?? ""}
              month={month}
              year={year}
              tasks={clientMonthTasks}
              onSelectTask={setSelectedId}
            />
          )}

          {mode !== "agenda" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-8 xl:col-span-9">
                {mode === "week" && (
                  <WeekGrid
                    clientId={selectedClient?.id ?? ""}
                    month={month}
                    year={year}
                    tasks={clientMonthTasks}
                    selectedId={selectedId}
                    onSelect={(id) => {
                      setPickerDay(null);
                      setSelectedId(id);
                    }}
                  />
                )}
                {mode === "month" && (
                  <MonthGrid
                    clientId={selectedClient?.id ?? ""}
                    tasks={clientMonthTasks}
                    month={month}
                    year={year}
                    selectedDay={pickerDay}
                    onSelect={(id) => {
                      setPickerDay(null);
                      setSelectedId(id);
                    }}
                    onSelectDay={(day) => setPickerDay(day)}
                  />
                )}
              </div>
              <div className="lg:col-span-4 xl:col-span-3">
                <UpcomingInspector
                  task={selectedTask}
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
      </AnimatePresence>

      <MonthlyReportModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        client={selectedClient}
        monthLabel={MONTHS[month]}
        year={year}
        tasks={clientMonthTasks}
      />
    </div>
  );
}
