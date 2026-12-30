"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronRight,
  Clock,
  Copy,
  MessageSquare,
  Trash2,
  Video,
} from "lucide-react";
import {
  CLIENT_PALETTES,
  TASK_STATUS_META,
  type Client,
  type TaskItem,
  type TeamMember,
} from "@/lib/types";
import { productionLabel, publicationOf, publishing } from "@/lib/taskWorkflow";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import { EdgeLightButton } from "@/components/ui/EdgeLight";

export interface HoveredPlannerItem {
  task: TaskItem;
  rect: DOMRect;
}

interface PlannerTaskHoverCardProps {
  hovered: HoveredPlannerItem | null;
  client: Client | undefined;
  assignees: TeamMember[];
  canDelete?: boolean;
  onMouseEnterCard: () => void;
  onMouseLeaveCard: () => void;
  onOpenTask: (taskId: string) => void;
  onDuplicate?: (taskId: string) => void;
  onDelete?: (taskId: string) => void;
}

/**
 * Tarjeta flotante ampliada al pasar el cursor sobre una pieza del Planificador
 * (inspirada en el popover de Schedule): muestra título completo sin recortes,
 * cliente, horario, responsables, etapa de publicación, notas y acciones rápidas.
 */
export function PlannerTaskHoverCard({
  hovered,
  client,
  assignees,
  canDelete = false,
  onMouseEnterCard,
  onMouseLeaveCard,
  onOpenTask,
  onDuplicate,
  onDelete,
}: PlannerTaskHoverCardProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setMounted(true), 0);
    return () => window.clearTimeout(t);
  }, []);

  if (!mounted || typeof document === "undefined") return null;

  const computePosition = (rect: DOMRect) => {
    const cardWidth = Math.min(328, window.innerWidth - 24);
    const estimatedHeight = 270;
    const spaceBelow = window.innerHeight - rect.bottom;
    const placeAbove = spaceBelow < estimatedHeight + 16 && rect.top > estimatedHeight;

    const top = placeAbove
      ? Math.max(12, rect.top - estimatedHeight - 8)
      : Math.min(window.innerHeight - estimatedHeight - 12, rect.bottom + 8);

    const centeredLeft = rect.left + rect.width / 2 - cardWidth / 2;
    const left = Math.max(12, Math.min(window.innerWidth - cardWidth - 12, centeredLeft));

    return { top, left, width: cardWidth };
  };

  return createPortal(
    <AnimatePresence>
      {hovered && (
        <HoverCardBody
          key={hovered.task.id}
          hovered={hovered}
          pos={computePosition(hovered.rect)}
          client={client}
          assignees={assignees}
          canDelete={canDelete}
          onMouseEnterCard={onMouseEnterCard}
          onMouseLeaveCard={onMouseLeaveCard}
          onOpenTask={onOpenTask}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
        />
      )}
    </AnimatePresence>,
    document.body,
  );
}

function HoverCardBody({
  hovered,
  pos,
  client,
  assignees,
  canDelete,
  onMouseEnterCard,
  onMouseLeaveCard,
  onOpenTask,
  onDuplicate,
  onDelete,
}: {
  hovered: HoveredPlannerItem;
  pos: { top: number; left: number; width: number };
  client: Client | undefined;
  assignees: TeamMember[];
  canDelete: boolean;
  onMouseEnterCard: () => void;
  onMouseLeaveCard: () => void;
  onOpenTask: (taskId: string) => void;
  onDuplicate?: (taskId: string) => void;
  onDelete?: (taskId: string) => void;
}) {
  const { task } = hovered;
  const palette = client ? CLIENT_PALETTES[client.palette] : CLIENT_PALETTES.amber;
  const statusMeta = TASK_STATUS_META[task.status];
  const isInternalNote = task.tags?.includes("nota_interna");
  const pubState = publishing[publicationOf(task)];
  const dateFormatted = `${String(task.planDay).padStart(2, "0")}/${String(
    task.planMonth + 1,
  ).padStart(2, "0")}/${task.planYear}`;
  const timeFormatted =
    task.startTime && task.endTime
      ? `${task.startTime} a ${task.endTime}`
      : task.startTime || "Horario flexible";
  const notePreview = (task.notes || task.description || "").trim();

  return (
    <motion.div
      role="dialog"
      aria-label={`Vista previa de ${task.title}`}
      initial={{ opacity: 0, scale: 0.95, y: 6 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96, y: 4 }}
      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
      onMouseEnter={onMouseEnterCard}
      onMouseLeave={onMouseLeaveCard}
      style={{ top: pos.top, left: pos.left, width: pos.width }}
      className="fixed z-[90] hidden md:block rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] p-4 shadow-[var(--shadow-float)] space-y-3"
    >
      {/* Header: Avatar cliente + Título completo + Estado */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <span
            className="keep-light grid size-9 shrink-0 place-items-center rounded-xl text-xs font-extrabold border border-black/10"
            style={{ backgroundColor: palette.bg, color: palette.textOnPastel }}
          >
            {(client?.name ?? "IN").slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="text-[13px] font-extrabold leading-snug text-[var(--text-primary)] break-words">
              {task.title}
            </p>
            <p className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
              {client?.name ?? "Interna"} · {task.category}
            </p>
          </div>
        </div>

        <span
          className="keep-light inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold shrink-0"
          style={{ backgroundColor: statusMeta.bg, color: statusMeta.fg }}
        >
          <span
            className="size-1.5 rounded-full"
            style={{ backgroundColor: statusMeta.dot }}
          />
          {isInternalNote ? statusMeta.label : productionLabel(task.status)}
        </span>
      </div>

      {/* Tabla de metadatos estilo Schedule */}
      <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)] text-[11px]">
        <div className="flex items-center justify-between gap-2 py-1.5">
          <span className="text-[var(--text-muted)] font-semibold">Horario</span>
          <span className="font-mono font-bold text-[var(--text-primary)] inline-flex items-center gap-1">
            <Clock className="w-3 h-3 text-[var(--ui-accent-ink)]" />
            {timeFormatted} · {dateFormatted}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 py-1.5">
          <span className="text-[var(--text-muted)] font-semibold">Equipo</span>
          {assignees.length === 0 ? (
            <span className="font-semibold text-[var(--text-muted)]">Sin asignar</span>
          ) : (
            <div className="flex items-center gap-1.5 min-w-0">
              <ProfileAvatar
                icon={assignees[0].icon}
                color={assignees[0].color}
                avatarUrl={assignees[0].avatarUrl}
                size="xs"
              />
              <span className="font-bold text-[var(--text-primary)] truncate max-w-[165px]">
                {assignees.map((a) => a.name).join(", ")}
              </span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 py-1.5">
          <span className="text-[var(--text-muted)] font-semibold">Pieza</span>
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-[var(--text-primary)]">
              {task.contentType}
              {task.platforms.length > 0 ? ` · ${task.platforms.join(", ")}` : ""}
            </span>
            {!isInternalNote && (
              <span
                className="keep-light rounded px-1.5 py-0.2 text-[9.5px] font-bold"
                style={{ backgroundColor: pubState.bg, color: pubState.fg }}
              >
                {pubState.label}
              </span>
            )}
          </div>
        </div>

        {notePreview && (
          <div className="flex items-start justify-between gap-3 py-1.5">
            <span className="text-[var(--text-muted)] font-semibold shrink-0">Nota</span>
            <span className="text-[var(--text-secondary)] text-right line-clamp-2">
              <span className="inline-block size-1.5 rounded-full bg-amber-500 mr-1 align-middle" />
              {notePreview}
            </span>
          </div>
        )}
      </div>

      {/* Acciones rápidas */}
      <div className="flex items-center justify-end gap-2">

        {task.hasMeeting ? (
          <a
            href="https://meet.google.com/new"
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-8 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-primary)] hover:bg-[var(--ui-hover)]"
          >
            <Video className="w-3.5 h-3.5 text-[#16A34A]" />
            <span>Meet</span>
          </a>
        ) : (
          <Link
            href={`/tasks?task=${encodeURIComponent(task.id)}`}
            className="inline-flex min-h-8 items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-primary)] hover:bg-[var(--ui-hover)]"
          >
            <MessageSquare className="w-3 h-3" />
            <span>Hilo</span>
          </Link>
        )}

        {onDuplicate && (
          <button
            type="button"
            title="Duplicar pieza"
            onClick={() => onDuplicate(task.id)}
            className="grid size-8 shrink-0 place-items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--ui-hover)] cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
        )}

        {canDelete && onDelete && (
          <button
            type="button"
            title="Eliminar pieza"
            onClick={() => onDelete(task.id)}
            className="grid size-8 shrink-0 place-items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-rose-500 hover:border-rose-500/40 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </motion.div>
  );
}
