"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  Download,
  FilePlus2,
  Filter,
  Layers,
  Lock,
  Printer,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import {
  CLIENT_PALETTES,
  TaskItem,
  TeamMember,
} from "@/lib/types";
import {
  hasPublication,
  productionLabel,
  publicationOf,
  publishing,
} from "@/lib/taskWorkflow";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import { RevealStack } from "@/components/motion/RevealStack";

const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

type BitacoraTab =
  | "all"
  | "publications"
  | "production"
  | "in_progress"
  | "completed"
  | "pending";

type PeriodMode = "month" | "all";

interface MemberMetrics {
  member: TeamMember;
  createdCount: number;
  createdPublications: number;
  createdTasks: number;
  inProgressCount: number;
  completedProductionCount: number;
  publishedCount: number;
  scheduledCount: number;
  plannedPubCount: number;
  pendingCount: number;
  pubUnits: number;
  disUnits: number;
  vidUnits: number;
}

function formatShortDateTime(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("es-AR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function taskMatchesMonth(task: TaskItem, month: number, year: number): boolean {
  if (task.planYear === year && task.planMonth === month) return true;
  const stamps = [
    task.createdAt,
    task.productionChange?.at,
    task.publicationChange?.at,
  ].filter(Boolean) as string[];
  return stamps.some((iso) => {
    const d = new Date(iso);
    return !Number.isNaN(d.getTime()) && d.getFullYear() === year && d.getMonth() === month;
  });
}

function isCompletedProduction(task: TaskItem): boolean {
  return task.status === "completada" || task.status === "finalizada";
}

function isInProgressProduction(task: TaskItem): boolean {
  return task.status === "en_progreso" || task.status === "en_revision";
}

function isPendingProduction(task: TaskItem): boolean {
  return (
    task.status === "borrador" ||
    task.status === "a_planificar" ||
    task.status === "planificada"
  );
}

function effectiveProductionActor(task: TaskItem): string | undefined {
  if (task.productionChange?.by) return task.productionChange.by;
  if (isCompletedProduction(task)) {
    return task.assigneeIds[0] || task.createdBy || undefined;
  }
  return undefined;
}

function taskInvolvesMember(task: TaskItem, memberId: string): boolean {
  return (
    task.createdBy === memberId ||
    task.assigneeIds.includes(memberId) ||
    task.productionChange?.by === memberId ||
    task.publicationChange?.by === memberId
  );
}

function sortKeyMs(task: TaskItem): number {
  const candidates = [
    task.publicationChange?.at,
    task.productionChange?.at,
    task.createdAt,
  ]
    .map((iso) => (iso ? Date.parse(iso) : NaN))
    .filter((n) => !Number.isNaN(n));
  if (candidates.length > 0) return Math.max(...candidates);
  return new Date(task.planYear, task.planMonth, task.planDay || 1).getTime();
}

function computeMemberMetrics(member: TeamMember, pool: TaskItem[]): MemberMetrics {
  let createdCount = 0;
  let createdPublications = 0;
  let createdTasks = 0;
  let inProgressCount = 0;
  let completedProductionCount = 0;
  let publishedCount = 0;
  let scheduledCount = 0;
  let plannedPubCount = 0;
  let pendingCount = 0;
  let pubUnits = 0;
  let disUnits = 0;
  let vidUnits = 0;

  for (const t of pool) {
    const isPub = hasPublication(t);
    if (t.createdBy === member.id) {
      createdCount += 1;
      if (isPub) createdPublications += 1;
      else createdTasks += 1;
    }

    const assignedOrCreated =
      t.assigneeIds.includes(member.id) || t.createdBy === member.id;

    if (
      assignedOrCreated &&
      (isInProgressProduction(t) ||
        (isPub && (publicationOf(t) === "programada" || publicationOf(t) === "parcial")))
    ) {
      inProgressCount += 1;
    }

    if (
      assignedOrCreated &&
      isPendingProduction(t) &&
      (!isPub || publicationOf(t) === "pendiente")
    ) {
      pendingCount += 1;
    }

    const prodActor = effectiveProductionActor(t);
    if (isCompletedProduction(t) && (prodActor === member.id || t.assigneeIds.includes(member.id))) {
      completedProductionCount += 1;
      pubUnits += t.pubCount ?? 0;
      disUnits += t.disCount ?? 0;
      vidUnits += t.vidCount ?? 0;
    }

    if (isPub && t.publicationChange?.by === member.id) {
      const pubState = publicationOf(t);
      if (pubState === "publicada" || pubState === "parcial") publishedCount += 1;
      else if (pubState === "programada") scheduledCount += 1;
      else if (pubState === "planificada") plannedPubCount += 1;
    }
  }

  return {
    member,
    createdCount,
    createdPublications,
    createdTasks,
    inProgressCount,
    completedProductionCount,
    publishedCount,
    scheduledCount,
    plannedPubCount,
    pendingCount,
    pubUnits,
    disUnits,
    vidUnits,
  };
}

export function BitacoraView() {
  const { tasks, clients, members, currentUser, activeFlavor } = useAppStore();
  const isAdmin = currentUser?.appRole === "admin";

  const now = useMemo(() => new Date(), []);
  const [periodMode, setPeriodMode] = useState<PeriodMode>("month");
  const [month, setMonth] = useState<number>(() => now.getMonth());
  const [year, setYear] = useState<number>(() => now.getFullYear());
  const [adminSelection, setAdminSelection] = useState<string>("all");
  const [clientFilter, setClientFilter] = useState<string>("all");
  const [tab, setTab] = useState<BitacoraTab>("all");
  const [query, setQuery] = useState("");
  const [pdfOpen, setPdfOpen] = useState(false);

  const availableYears = useMemo(() => {
    const set = new Set<number>([now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1]);
    for (const t of tasks) {
      if (Number.isFinite(t.planYear)) set.add(t.planYear);
    }
    return [...set].sort((a, b) => a - b);
  }, [tasks, now]);

  const activeMemberId = isAdmin ? adminSelection : (currentUser?.id ?? "");

  const memberMap = useMemo(() => {
    const map = new Map<string, TeamMember>();
    for (const m of members) map.set(m.id, m);
    return map;
  }, [members]);

  const clientMap = useMemo(() => {
    const map = new Map<string, (typeof clients)[number]>();
    for (const c of clients) map.set(c.id, c);
    return map;
  }, [clients]);

  const archivedClientIds = useMemo(
    () => new Set(clients.filter((c) => c.archivedAt).map((c) => c.id)),
    [clients]
  );

  const scopedPool = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks.filter((t) => {
      if (t.clientId && archivedClientIds.has(t.clientId)) return false;
      if (periodMode === "month" && !taskMatchesMonth(t, month, year)) return false;
      if (clientFilter === "internal" && t.clientId) return false;
      if (clientFilter !== "all" && clientFilter !== "internal" && t.clientId !== clientFilter) {
        return false;
      }
      if (q) {
        const clientName = t.clientId ? clientMap.get(t.clientId)?.name ?? "" : "interna";
        const haystack = `${t.title} ${t.description} ${clientName}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, archivedClientIds, periodMode, month, year, clientFilter, query, clientMap]);

  const teamMetrics = useMemo(
    () => members.map((m) => computeMemberMetrics(m, scopedPool)),
    [members, scopedPool]
  );

  const selectedMember =
    activeMemberId && activeMemberId !== "all"
      ? memberMap.get(activeMemberId) ?? null
      : null;

  const selectedMetrics = useMemo(() => {
    if (!selectedMember) return null;
    return computeMemberMetrics(selectedMember, scopedPool);
  }, [selectedMember, scopedPool]);

  const memberTasks = useMemo(() => {
    const base =
      activeMemberId === "all"
        ? scopedPool
        : activeMemberId
          ? scopedPool.filter((t) => taskInvolvesMember(t, activeMemberId))
          : [];

    const filtered = base.filter((t) => {
      const isPub = hasPublication(t);
      if (tab === "publications") return isPub;
      if (tab === "production") return !isPub;
      if (tab === "in_progress") {
        return (
          isInProgressProduction(t) ||
          (isPub && (publicationOf(t) === "programada" || publicationOf(t) === "parcial"))
        );
      }
      if (tab === "completed") {
        return isCompletedProduction(t) || (isPub && publicationOf(t) === "publicada");
      }
      if (tab === "pending") {
        return isPendingProduction(t) && (!isPub || publicationOf(t) === "pendiente");
      }
      return true;
    });

    return [...filtered].sort((a, b) => sortKeyMs(b) - sortKeyMs(a));
  }, [scopedPool, activeMemberId, tab]);

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month + delta, 1);
    setMonth(d.getMonth());
    setYear(d.getFullYear());
  };

  const resolveMemberName = (id?: string) => {
    if (!id) return null;
    return memberMap.get(id)?.name ?? "Integrante";
  };

  return (
    <RevealStack className="space-y-5 pb-10">
      {/* Cabecera */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--ui-action-bg)] text-[var(--ui-action-text)]">
              <ClipboardList className="h-4 w-4" />
            </span>
            <h1 className="font-editorial text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Bitácora de Trabajo
            </h1>
            {isAdmin ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                <ShieldCheck className="h-3.5 w-3.5" />
                Vista Admin
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-canvas-alt)] border border-[var(--border-subtle)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)]">
                <Lock className="h-3 w-3" />
                Mi registro personal
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Seguimiento automático de tareas creadas, producción completada y publicaciones planificadas o publicadas.
          </p>
        </div>

        {/* Controles de período */}
        <div className="flex flex-wrap items-center gap-2">
          <div data-tour="period" className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setPeriodMode("month")}
              className={`rounded-lg px-2.5 py-1 font-bold transition-colors cursor-pointer ${
                periodMode === "month"
                  ? "bg-[var(--ui-action-bg)] text-[var(--ui-action-text)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Por mes
            </button>
            <button
              type="button"
              onClick={() => setPeriodMode("all")}
              className={`rounded-lg px-2.5 py-1 font-bold transition-colors cursor-pointer ${
                periodMode === "all"
                  ? "bg-[var(--ui-action-bg)] text-[var(--ui-action-text)]"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              Todo el historial
            </button>
          </div>

          {periodMode === "month" && (
            <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1 text-xs font-bold text-[var(--text-primary)]">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-canvas-alt)] cursor-pointer"
                aria-label="Mes anterior"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <select
                aria-label="Mes"
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="bg-transparent px-1 py-0.5 text-xs font-bold text-[var(--text-primary)] focus:outline-none cursor-pointer"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx}>
                    {name}
                  </option>
                ))}
              </select>
              <select
                aria-label="Año"
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="bg-transparent px-1 py-0.5 text-xs font-bold text-[var(--text-primary)] focus:outline-none cursor-pointer"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-canvas-alt)] cursor-pointer"
                aria-label="Mes siguiente"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <button data-tour="pdf"
            type="button"
            onClick={() => setPdfOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--ui-action-bg)] px-3 py-1.5 text-xs font-bold text-[var(--ui-action-text)] hover:opacity-90 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Descargar PDF
          </button>
        </div>
      </div>

      {/* Selector de integrante (solo Admin) */}
      {isAdmin && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAdminSelection("all")}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
              adminSelection === "all"
                ? "border-transparent bg-[var(--ui-action-bg)] text-[var(--ui-action-text)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Todo el equipo ({members.length})
          </button>
          {members.map((m) => {
            const active = adminSelection === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setAdminSelection(m.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer ${
                  active
                    ? "border-transparent bg-[var(--ui-action-bg)] text-[var(--ui-action-text)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <ProfileAvatar
                  icon={m.icon}
                  avatarUrl={m.avatarUrl}
                  color={m.color}
                  size="xs"
                />
                <span>{m.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Resumen comparativo del equipo (solo Admin en vista "all") */}
      {isAdmin && activeMemberId === "all" && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {teamMetrics.map((m) => (
            <div
              key={m.member.id}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col justify-between gap-3 hover:border-[var(--border-strong)] transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ProfileAvatar
                    icon={m.member.icon}
                    avatarUrl={m.member.avatarUrl}
                    color={m.member.color}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                      {m.member.name}
                    </p>
                    <p className="truncate text-[11px] text-[var(--text-muted)]">
                      {m.member.role}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAdminSelection(m.member.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer shrink-0"
                >
                  Ver detalle <ArrowUpRight className="h-3 w-3" />
                </button>
              </div>

              <div className="grid grid-cols-4 gap-1.5 text-center">
                <div className="rounded-lg bg-[var(--bg-canvas-alt)] p-2">
                  <p className="text-[10px] font-semibold text-[var(--text-muted)]">Creadas</p>
                  <p className="text-base font-bold text-[var(--text-primary)]">{m.createdCount}</p>
                </div>
                <div className="rounded-lg bg-[var(--bg-canvas-alt)] p-2">
                  <p className="text-[10px] font-semibold text-[var(--text-muted)]">Proceso</p>
                  <p className="text-base font-bold text-amber-600 dark:text-amber-400">
                    {m.inProgressCount}
                  </p>
                </div>
                <div className="rounded-lg bg-[var(--bg-canvas-alt)] p-2">
                  <p className="text-[10px] font-semibold text-[var(--text-muted)]">Prod. OK</p>
                  <p className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                    {m.completedProductionCount}
                  </p>
                </div>
                <div className="rounded-lg bg-[var(--bg-canvas-alt)] p-2">
                  <p className="text-[10px] font-semibold text-[var(--text-muted)]">Publicadas</p>
                  <p className="text-base font-bold text-sky-600 dark:text-sky-400">
                    {m.publishedCount + m.scheduledCount}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] border-t border-[var(--border-subtle)] pt-2">
                <span>
                  Pendientes/borrador: <strong className="text-[var(--text-primary)]">{m.pendingCount}</strong>
                </span>
                <span className="font-mono">
                  PUB {m.pubUnits} · DIS {m.disUnits} · VID {m.vidUnits}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* KPIs individuales cuando hay un integrante seleccionado (o usuario miembro) */}
      {selectedMetrics && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span className="font-bold">Creadas</span>
              <FilePlus2 className="h-4 w-4" />
            </div>
            <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
              {selectedMetrics.createdCount}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              {selectedMetrics.createdPublications} pub. · {selectedMetrics.createdTasks} tareas
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span className="font-bold">En proceso</span>
              <Clock3 className="h-4 w-4 text-amber-500" />
            </div>
            <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
              {selectedMetrics.inProgressCount}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              En producción o revisión
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span className="font-bold">Producción completada</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            </div>
            <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
              {selectedMetrics.completedProductionCount}
            </p>
            <p className="mt-0.5 text-[11px] font-mono text-[var(--text-secondary)]">
              PUB {selectedMetrics.pubUnits} · DIS {selectedMetrics.disUnits} · VID{" "}
              {selectedMetrics.vidUnits}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span className="font-bold">Planificadas / Publicadas</span>
              <Send className="h-4 w-4 text-sky-500" />
            </div>
            <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
              {selectedMetrics.publishedCount +
                selectedMetrics.scheduledCount +
                selectedMetrics.plannedPubCount}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              {selectedMetrics.publishedCount} pub. · {selectedMetrics.scheduledCount} prog. ·{" "}
              {selectedMetrics.plannedPubCount} plan.
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span className="font-bold">Sin hacer / Borrador</span>
              <Sparkles className="h-4 w-4" />
            </div>
            <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
              {selectedMetrics.pendingCount}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              Borrador o por hacer
            </p>
          </div>
        </div>
      )}

      {/* Filtros de la bitácora */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-3">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)] p-1 text-xs">
            {(
              [
                { value: "all", label: "Todo" },
                { value: "publications", label: "Publicaciones" },
                { value: "production", label: "Tareas" },
                { value: "in_progress", label: "En proceso" },
                { value: "completed", label: "Completadas" },
                { value: "pending", label: "Sin hacer" },
              ] as const
            ).map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setTab(item.value)}
                className={`rounded-lg px-2.5 py-1 font-bold transition-colors cursor-pointer ${
                  tab === item.value
                    ? "bg-[var(--ui-action-bg)] text-[var(--ui-action-text)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar pieza o cliente…"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs">
              <Filter className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <select
                value={clientFilter}
                onChange={(e) => setClientFilter(e.target.value)}
                className="bg-transparent text-xs font-semibold text-[var(--text-primary)] focus:outline-none cursor-pointer"
              >
                <option value="all">Todos los clientes</option>
                <option value="internal">Solo internas</option>
                {clients
                  .filter((c) => !c.archivedAt)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>
        </div>

        {/* Listado de trazabilidad */}
        {memberTasks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] py-10 text-center text-xs text-[var(--text-muted)]">
            No hay movimientos registrados con los filtros seleccionados.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {memberTasks.map((task) => {
              const client = task.clientId ? clientMap.get(task.clientId) : undefined;
              const palette = client ? CLIENT_PALETTES[client.palette] : undefined;
              const isPub = hasPublication(task);
              const pubState = isPub ? publicationOf(task) : null;
              const pubMeta = pubState ? publishing[pubState] : null;
              const creatorName = resolveMemberName(task.createdBy) ?? "Sistema";
              const prodByName = resolveMemberName(task.productionChange?.by);
              const pubByName = resolveMemberName(task.publicationChange?.by);
              const assigneeNames = task.assigneeIds
                .map((id) => resolveMemberName(id))
                .filter(Boolean) as string[];
              const targetHref = isPub
                ? `/planner?task=${encodeURIComponent(task.id)}&year=${task.planYear}&month=${task.planMonth}&day=${task.planDay}${
                    task.clientId ? `&client=${encodeURIComponent(task.clientId)}` : ""
                  }`
                : `/tasks?task=${encodeURIComponent(task.id)}&allDates=1&type=all`;

              return (
                <div
                  key={task.id}
                  className="flex flex-col gap-2 py-3 first:pt-1 last:pb-1 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {client && palette ? (
                        <span
                          className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{ backgroundColor: palette.bg, color: palette.textOnPastel }}
                        >
                          {client.name}
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-[var(--bg-canvas-alt)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                          Interna
                        </span>
                      )}
                      <span className="rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                        {isPub ? "Publicación" : "Tarea"}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                        <CalendarDays className="h-3 w-3" />
                        {String(task.planDay).padStart(2, "0")}/
                        {String(task.planMonth + 1).padStart(2, "0")}/{task.planYear}
                      </span>
                      {(task.pubCount || task.disCount || task.vidCount) ? (
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          · P:{task.pubCount ?? 0} D:{task.disCount ?? 0} V:{task.vidCount ?? 0}
                        </span>
                      ) : null}
                    </div>

                    <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                      {task.title}
                    </p>

                    {/* Cadena automática de autoría */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-secondary)]">
                      <span>
                        Creada por <strong className="text-[var(--text-primary)]">{creatorName}</strong>
                        {task.createdAt ? (
                          <span className="text-[var(--text-muted)]">
                            {" "}
                            ({formatShortDateTime(task.createdAt)})
                          </span>
                        ) : null}
                      </span>

                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="h-3 w-3 text-[var(--text-muted)]" />
                        {assigneeNames.length > 0 ? (
                          <strong className="text-[var(--text-primary)]">
                            {assigneeNames.join(", ")}
                          </strong>
                        ) : (
                          <span className="text-[var(--text-muted)]">Sin responsable</span>
                        )}
                      </span>

                      <span>
                        Producción:{" "}
                        <strong className="text-[var(--text-primary)]">
                          {productionLabel(task.status)}
                        </strong>
                        {prodByName ? (
                          <span className="text-[var(--text-muted)]">
                            {" "}
                            por <strong className="text-[var(--text-secondary)]">{prodByName}</strong>
                            {task.productionChange?.at
                              ? ` (${formatShortDateTime(task.productionChange.at)})`
                              : ""}
                          </span>
                        ) : null}
                      </span>

                      {isPub && pubMeta ? (
                        <span>
                          Planificador:{" "}
                          <strong className="text-[var(--text-primary)]">{pubMeta.label}</strong>
                          {pubByName ? (
                            <span className="text-[var(--text-muted)]">
                              {" "}
                              por <strong className="text-[var(--text-secondary)]">{pubByName}</strong>
                              {task.publicationChange?.at
                                ? ` (${formatShortDateTime(task.publicationChange.at)})`
                                : ""}
                            </span>
                          ) : null}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {pubMeta && (
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                        style={{ backgroundColor: pubMeta.bg, color: pubMeta.fg }}
                      >
                        {pubMeta.label}
                      </span>
                    )}
                    <Link
                      href={targetHref}
                      className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                    >
                      Abrir <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {pdfOpen && (
        <BitacoraPdfModal
          onClose={() => setPdfOpen(false)}
          agencyName={activeFlavor.agencyName}
          periodLabel={periodMode === "month" ? `${MONTH_NAMES[month]} ${year}` : "Historial completo"}
          scopeLabel={
            selectedMember
              ? selectedMember.name
              : isAdmin
                ? "Todo el equipo"
                : currentUser?.name ?? "Mi registro"
          }
          isAdminTeamView={isAdmin && activeMemberId === "all"}
          teamMetrics={teamMetrics}
          selectedMetrics={selectedMetrics}
          tasks={memberTasks}
          clientMap={clientMap}
          resolveMemberName={resolveMemberName}
        />
      )}
    </RevealStack>
  );
}

function BitacoraPdfModal({
  onClose,
  agencyName,
  periodLabel,
  scopeLabel,
  isAdminTeamView,
  teamMetrics,
  selectedMetrics,
  tasks,
  clientMap,
  resolveMemberName,
}: {
  onClose: () => void;
  agencyName: string;
  periodLabel: string;
  scopeLabel: string;
  isAdminTeamView: boolean;
  teamMetrics: MemberMetrics[];
  selectedMetrics: MemberMetrics | null;
  tasks: TaskItem[];
  clientMap: Map<string, { name: string }>;
  resolveMemberName: (id?: string) => string | null;
}) {
  const filename = `Bitacora - ${scopeLabel} - ${periodLabel} - ${agencyName}`
    .replaceAll(/[\\/:*?"<>|]/g, "")
    .trim();

  useEffect(() => {
    document.body.classList.add("printing-report");
    const prevTitle = document.title;
    document.title = filename;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.classList.remove("printing-report");
      document.title = prevTitle;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [filename, onClose]);

  const handlePrint = () => {
    document.title = filename;
    window.setTimeout(() => window.print(), 60);
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      id="monthly-pdf-portal"
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/55 p-4 sm:p-6"
    >
      <div className="pdf-modal-backdrop fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="pdf-modal-shell relative z-10 w-full max-w-4xl rounded-2xl border border-[#E6E2D8] bg-white text-[#141413] shadow-2xl">
        {/* Barra superior (oculta al imprimir) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#E6E2D8] px-5 py-3 print:hidden">
          <div>
            <p className="text-sm font-bold">Vista previa PDF — Bitácora</p>
            <p className="text-[11px] text-[#5C5A55]">
              Archivo sugerido: <span className="font-mono">{filename}.pdf</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#141413] px-3.5 py-2 text-xs font-bold text-white hover:opacity-90 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Guardar / Imprimir PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#E6E2D8] p-2 text-[#5C5A55] hover:text-[#141413] cursor-pointer"
              aria-label="Cerrar vista previa"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Contenido imprimible A4 */}
        <div className="p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E6E2D8] pb-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#5C5A55]">
                {agencyName} · Bitácora de Trabajo
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight">
                {scopeLabel} — {periodLabel}
              </h2>
            </div>
            <p className="text-[11px] text-[#5C5A55]">
              Generado el {new Date().toLocaleDateString("es-AR")} · {tasks.length} registro
              {tasks.length === 1 ? "" : "s"}
            </p>
          </div>

          {isAdminTeamView && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#5C5A55]">
                Resumen por integrante
              </h3>
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E6E2D8] text-[10px] uppercase text-[#5C5A55]">
                    <th className="py-1.5 pr-2">Integrante</th>
                    <th className="py-1.5 px-2 text-right">Creadas</th>
                    <th className="py-1.5 px-2 text-right">En proceso</th>
                    <th className="py-1.5 px-2 text-right">Prod. OK</th>
                    <th className="py-1.5 px-2 text-right">Publicadas</th>
                    <th className="py-1.5 px-2 text-right">Pendientes</th>
                    <th className="py-1.5 pl-2 text-right">P / D / V</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E2D8]">
                  {teamMetrics.map((m) => (
                    <tr key={m.member.id}>
                      <td className="py-1.5 pr-2 font-bold">{m.member.name}</td>
                      <td className="py-1.5 px-2 text-right">{m.createdCount}</td>
                      <td className="py-1.5 px-2 text-right">{m.inProgressCount}</td>
                      <td className="py-1.5 px-2 text-right">{m.completedProductionCount}</td>
                      <td className="py-1.5 px-2 text-right">
                        {m.publishedCount + m.scheduledCount}
                      </td>
                      <td className="py-1.5 px-2 text-right">{m.pendingCount}</td>
                      <td className="py-1.5 pl-2 text-right font-mono text-[11px]">
                        {m.pubUnits}/{m.disUnits}/{m.vidUnits}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {selectedMetrics && (
            <div className="grid grid-cols-5 gap-2 text-center">
              <div className="rounded-xl border border-[#E6E2D8] p-2.5">
                <p className="text-[10px] font-bold text-[#5C5A55]">Creadas</p>
                <p className="text-lg font-bold">{selectedMetrics.createdCount}</p>
              </div>
              <div className="rounded-xl border border-[#E6E2D8] p-2.5">
                <p className="text-[10px] font-bold text-[#5C5A55]">En proceso</p>
                <p className="text-lg font-bold">{selectedMetrics.inProgressCount}</p>
              </div>
              <div className="rounded-xl border border-[#E6E2D8] p-2.5">
                <p className="text-[10px] font-bold text-[#5C5A55]">Prod. OK</p>
                <p className="text-lg font-bold">{selectedMetrics.completedProductionCount}</p>
              </div>
              <div className="rounded-xl border border-[#E6E2D8] p-2.5">
                <p className="text-[10px] font-bold text-[#5C5A55]">Pub. / Prog.</p>
                <p className="text-lg font-bold">
                  {selectedMetrics.publishedCount + selectedMetrics.scheduledCount}
                </p>
              </div>
              <div className="rounded-xl border border-[#E6E2D8] p-2.5">
                <p className="text-[10px] font-bold text-[#5C5A55]">Sin hacer</p>
                <p className="text-lg font-bold">{selectedMetrics.pendingCount}</p>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#5C5A55]">
              Detalle de piezas y tareas
            </h3>
            {tasks.length === 0 ? (
              <p className="text-xs text-[#5C5A55]">Sin registros en este período.</p>
            ) : (
              <table className="w-full border-collapse text-left text-[11px]">
                <thead>
                  <tr className="border-b border-[#E6E2D8] text-[10px] uppercase text-[#5C5A55]">
                    <th className="py-1.5 pr-2">Fecha</th>
                    <th className="py-1.5 px-2">Cliente</th>
                    <th className="py-1.5 px-2">Pieza / Tarea</th>
                    <th className="py-1.5 px-2">Creada por</th>
                    <th className="py-1.5 px-2">Producción</th>
                    <th className="py-1.5 pl-2">Planificador</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E2D8]">
                  {tasks.map((t) => {
                    const isPub = hasPublication(t);
                    const pubState = isPub ? publicationOf(t) : null;
                    const clientName = t.clientId
                      ? clientMap.get(t.clientId)?.name ?? "Cliente"
                      : "Interna";
                    const creator = resolveMemberName(t.createdBy) ?? "Sistema";
                    const prodBy = resolveMemberName(t.productionChange?.by);
                    const pubBy = resolveMemberName(t.publicationChange?.by);
                    return (
                      <tr key={t.id} className="align-top">
                        <td className="py-1.5 pr-2 whitespace-nowrap font-mono text-[10px]">
                          {String(t.planDay).padStart(2, "0")}/
                          {String(t.planMonth + 1).padStart(2, "0")}
                        </td>
                        <td className="py-1.5 px-2 font-semibold">{clientName}</td>
                        <td className="py-1.5 px-2">
                          <span className="font-bold">{t.title}</span>
                          <span className="block text-[10px] text-[#5C5A55]">
                            {isPub ? "Publicación" : "Tarea"}
                            {t.assigneeIds.length > 0
                              ? ` · Resp: ${t.assigneeIds
                                  .map((id) => resolveMemberName(id))
                                  .filter(Boolean)
                                  .join(", ")}`
                              : ""}
                          </span>
                        </td>
                        <td className="py-1.5 px-2">{creator}</td>
                        <td className="py-1.5 px-2">
                          {productionLabel(t.status)}
                          {prodBy ? (
                            <span className="block text-[10px] text-[#5C5A55]">por {prodBy}</span>
                          ) : null}
                        </td>
                        <td className="py-1.5 pl-2">
                          {isPub && pubState ? (
                            <>
                              {publishing[pubState].label}
                              {pubBy ? (
                                <span className="block text-[10px] text-[#5C5A55]">por {pubBy}</span>
                              ) : null}
                            </>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
