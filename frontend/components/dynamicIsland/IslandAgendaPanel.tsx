"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, Check, ChevronUp, Megaphone } from "lucide-react";
import { MetaSyncSwitches } from "@/components/meta/MetaSyncSwitches";
import { SpotifyLogo } from "@/components/dashboard/SpotifyLogo";
import { CLIENT_PALETTES } from "@/lib/types";
import { sparkleOnCompletion } from "@/lib/seasonalEvents";
import { teamMetaRunningLabel } from "@/lib/meta/teamSyncDisplay";
import { AGENDA_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { IslandMetaSyncButton } from "./IslandMetaSyncButton";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  ui: IslandUi;
  state: UseIslandStateReturn;
  contentVariants: ReturnType<typeof import("@/lib/dynamicIsland/islandContentVariants").islandContentVariants>;
};

export function IslandAgendaPanel({ ui, state, contentVariants }: Props) {
  const {
    textPrimary,
    muted,
    faint,
    ghost,
    inset,
    divider,
    softAction,
    linkText,
    focusRing,
    tone,
  } = ui;
  const {
    clients,
    updateTaskStatus,
    metaSync,
    spotify,
    dateLabel,
    hasTasks,
    doneCount,
    myTodayTasks,
    expandedTasks,
    extraTaskCount,
    showMetaSyncControl,
    metaSyncBusy,
    manualMetaSyncEnabled,
    batchSyncAllowed,
    collapseIsland,
    setMode,
  } = state;

  return (
    <motion.div
      key="expanded-agenda"
      id={AGENDA_PANEL_ID}
      role="dialog"
      aria-label="Agenda de hoy"
      variants={contentVariants}
      initial="enter"
      animate="center"
      exit="exit"
      data-dynamic-island-panel
      className="flex max-h-[min(34rem,72dvh)] min-w-0 flex-col gap-3 overflow-y-auto overscroll-contain p-4"
    >
      <div className={`flex items-start justify-between gap-2 border-b pb-2 ${divider}`}>
        <div className="min-w-0 space-y-1">
          <p className={`text-sm font-extrabold ${textPrimary}`}>Tu agenda · {dateLabel}</p>
          <div className="flex flex-wrap items-center gap-2">
            {showMetaSyncControl && metaSync ? (
              <IslandMetaSyncButton
                metaSync={metaSync}
                ghost={ghost}
                disabled={metaSyncBusy}
                compact={false}
              />
            ) : null}
            <p className={`text-[11px] ${muted}`}>
              {hasTasks
                ? `${doneCount}/${myTodayTasks.length} completadas`
                : "Sin entregas hoy"}
            </p>
          </div>
          {metaSync && (metaSync.linkedCount ?? 0) > 0 ? (
            <p className={`text-[10px] ${faint}`}>{metaSync.lastSyncLabel}</p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {spotify ? (
            <button
              type="button"
              onClick={() => setMode("spotify")}
              aria-label="Cambiar a Spotify"
              title="Spotify"
              className={`inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2.5 text-[10px] font-bold touch-manipulation ${ghost} ${focusRing}`}
            >
              <SpotifyLogo size={14} className="text-[#1DB954]" />
              Spotify
            </button>
          ) : null}
          <button
            type="button"
            onClick={collapseIsland}
            aria-label="Cerrar agenda"
            title="Cerrar (Esc)"
            className={`grid size-9 cursor-pointer place-items-center rounded-full touch-manipulation ${ghost} ${focusRing}`}
          >
            <ChevronUp className="size-4" />
          </button>
        </div>
      </div>

      {hasTasks ? (
        <ul className="space-y-1.5 pr-1">
          {expandedTasks.map((task) => {
            const client = clients.find((c) => c.id === task.clientId);
            const palette = client
              ? CLIENT_PALETTES[client.palette] ?? CLIENT_PALETTES.amber
              : CLIENT_PALETTES.amber;
            const isDone = task.status === "completada";
            return (
              <li
                key={task.id}
                className={`flex items-center justify-between gap-2 rounded-2xl px-3 py-2.5 ${inset}`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      const next = isDone ? "en_progreso" : "completada";
                      updateTaskStatus(task.id, next);
                      sparkleOnCompletion(e.currentTarget, next);
                    }}
                    className={`grid size-9 shrink-0 place-items-center rounded-full border cursor-pointer ${focusRing} ${
                      isDone ? "ui-accent border-transparent" : `bg-transparent ${divider}`
                    }`}
                  >
                    {isDone && <Check className="w-3 h-3 stroke-[3]" />}
                  </button>
                  <div className="min-w-0">
                    <p
                      className={`text-xs font-bold truncate ${textPrimary} ${
                        isDone ? "line-through opacity-55" : ""
                      }`}
                    >
                      {task.title}
                    </p>
                    <p className={`text-[10px] truncate flex items-center gap-1 ${muted}`}>
                      <span
                        className="size-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: palette.accent }}
                      />
                      {client?.name ?? "Interna"}
                    </p>
                  </div>
                </div>
                <Link
                  href={`/tasks?task=${encodeURIComponent(task.id)}`}
                  onClick={collapseIsland}
                  className={`grid size-9 place-items-center rounded-xl ${ghost} ${focusRing}`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className={`rounded-2xl px-3 py-3 text-xs ${inset} ${muted}`}>
          Día despejado.{" "}
          <Link href="/tasks?assignee=mine" onClick={collapseIsland} className={linkText}>
            Ver backlog →
          </Link>
        </div>
      )}

      {hasTasks && (
        <Link
          href="/tasks?assignee=mine"
          onClick={collapseIsland}
          className={`w-full inline-flex items-center justify-center gap-1 rounded-xl px-2 py-2.5 text-[11px] font-bold ${softAction} ${focusRing}`}
        >
          Ir a tareas
          {extraTaskCount > 0 ? ` (+${extraTaskCount} más)` : ""}
          <ArrowUpRight className="w-3 h-3" />
        </Link>
      )}

      <div className="flex gap-2">
        <Link
          href="/planner?assignee=mine"
          onClick={collapseIsland}
          className={`flex-1 inline-flex items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-bold ${softAction} ${focusRing}`}
        >
          Planificador
          <ArrowUpRight className="w-3 h-3" />
        </Link>
      </div>

      {metaSync && (metaSync.linkedCount ?? 0) > 0 && (
        <div className={`rounded-2xl px-3 py-2.5 text-[11px] space-y-2 ${inset}`}>
          <div>
            <p className={`font-bold inline-flex items-center gap-1.5 ${textPrimary}`}>
              <Megaphone className="w-3.5 h-3.5" />
              Meta Ads
            </p>
            <p className={`mt-0.5 ${muted}`}>
              {metaSync.displayProgress.status === "running"
                ? teamMetaRunningLabel(metaSync.teamSync) ||
                  `Sincronizando… ${metaSync.displayProgress.percent}%`
                : metaSync.displayProgress.status === "done"
                  ? `Última pasada: ${metaSync.displayProgress.succeededCount}/${metaSync.displayProgress.total} ok`
                  : `${metaSync.linkedCount} cuenta(s) vinculada(s) · ads_read`}
            </p>
            <p className={`mt-1 text-[10px] ${faint}`}>{metaSync.lastSyncLabel}</p>
            {metaSync.teamSyncBlockedMessage ? (
              <p className={`mt-1 text-[10px] font-semibold ${muted}`}>
                {metaSync.teamSyncBlockedMessage}
              </p>
            ) : null}
          </div>
          {manualMetaSyncEnabled && batchSyncAllowed ? (
            <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap">
              <button
                type="button"
                disabled={metaSyncBusy || metaSync.loadingLinks}
                onClick={() => void metaSync.syncBatch(10)}
                className={`inline-flex w-full min-w-0 flex-1 items-center justify-center rounded-xl px-2 py-2 text-[10.5px] font-bold disabled:opacity-45 ${ghost} cursor-pointer disabled:cursor-not-allowed sm:min-w-[9rem] ${focusRing}`}
              >
                {metaSync.teamSyncBlocked ? "Sync en curso" : "Pasada (tanda 10)"}
              </button>
              {metaSync.canSyncAllLinked && (metaSync.linkedCount ?? 0) > 10 && (
                <button
                  type="button"
                  disabled={metaSyncBusy || metaSync.loadingLinks}
                  onClick={() => void metaSync.syncAllLinked()}
                  className={`inline-flex w-full min-w-0 flex-1 items-center justify-center rounded-xl px-2 py-2 text-[10.5px] font-bold disabled:opacity-45 ${ghost} cursor-pointer disabled:cursor-not-allowed sm:min-w-[9rem] ${focusRing}`}
                >
                  Todas ({metaSync.linkedCount})
                </button>
              )}
            </div>
          ) : !manualMetaSyncEnabled ? (
            <p className={`text-[10px] font-semibold ${muted}`}>
              Refresh manual pausado para este workspace
              {metaSync.disabledByEnv ? " (kill switch de entorno activo)" : ""}.
            </p>
          ) : null}
          {!metaSync.autoSyncEnabled && (
            <p className={`text-[10px] ${faint}`}>
              Sync automático pausado{metaSync.disabledByEnv ? " por entorno" : ""}.
            </p>
          )}
          <div
            style={
              {
                "--text-primary": tone === "night" ? "#1c1917" : "#ffffff",
                "--text-secondary":
                  tone === "night" ? "#44403c" : "rgba(255,255,255,0.85)",
                "--text-muted":
                  tone === "night" ? "#57534e" : "rgba(255,255,255,0.72)",
                "--bg-muted":
                  tone === "night" ? "rgba(0,0,0,0.07)" : "rgba(255,255,255,0.14)",
                "--border-subtle":
                  tone === "night" ? "rgba(0,0,0,0.14)" : "rgba(255,255,255,0.22)",
                "--ui-accent": "#292524",
                "--island-warn": tone === "night" ? "#B45309" : "#fbbf24",
              } as React.CSSProperties
            }
          >
            <MetaSyncSwitches />
          </div>
        </div>
      )}
    </motion.div>
  );
}