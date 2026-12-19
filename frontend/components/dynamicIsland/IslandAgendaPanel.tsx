"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, Megaphone, Timer } from "lucide-react";
import { MetaSyncSwitches } from "@/components/meta/MetaSyncSwitches";
import { CLIENT_PALETTES } from "@/lib/types";
import { teamMetaRunningLabel } from "@/lib/meta/teamSyncDisplay";
import { AGENDA_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import { islandAgendaPanelBodyClass, islandDragHandle } from "@/lib/dynamicIsland/islandGlass";
import { useIslandMobileViewport } from "@/lib/dynamicIsland/useIslandMobileViewport";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { LIST_CONTAINER_VARIANTS, MOTION_SPRINGS } from "@/lib/motion/presets";
import { IslandMetaSyncButton } from "./IslandMetaSyncButton";
import { IslandAgendaTaskRow } from "./IslandAgendaTaskRow";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  ui: IslandUi;
  state: UseIslandStateReturn;
  contentVariants: ReturnType<typeof import("@/lib/dynamicIsland/islandContentVariants").islandContentVariants>;
};

export function IslandAgendaPanel({ ui, state, contentVariants }: Props) {
  const mobile = useIslandMobileViewport();
  const {
    textPrimary,
    muted,
    faint,
    ghost,
    inset,
    linkText,
    divider,
    focusRing,
    tone,
    countdownChip,
  } = ui;
  const {
    clients,
    metaSync,
    dateLabel,
    hasTasks,
    incompleteCount,
    doneCount,
    myTodayTasks,
    expandedTasks,
    extraTaskCount,
    nextTaskSummary,
    showMetaSyncControl,
    metaSyncBusy,
    manualMetaSyncEnabled,
    batchSyncAllowed,
    collapseIsland,
    reducedMotion,
    agendaHoverDismissable,
  } = state;

  const isModal = mobile && agendaHoverDismissable === false;
  const handle = islandDragHandle(tone);

  return (
    <motion.div
      key="expanded-agenda"
      id={AGENDA_PANEL_ID}
      role="dialog"
      aria-modal={isModal ? true : undefined}
      aria-label="Agenda de hoy"
      variants={contentVariants}
      initial="enter"
      animate="center"
      exit="exit"
      data-dynamic-island-panel
      className="flex min-w-0 flex-col"
    >
      <div className={`mx-5 border-t ${divider}`} />
      <div className={`${islandAgendaPanelBodyClass()} pt-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <p className={`text-[13px] font-extrabold leading-snug tracking-tight ${textPrimary}`}>
              {hasTasks
                ? `${incompleteCount} pendiente${incompleteCount === 1 ? "" : "s"} · ${dateLabel}`
                : `Agenda · ${dateLabel}`}
            </p>
            <p className={`mt-0.5 flex flex-wrap items-center gap-2 text-[11px] ${muted}`}>
              <span>
                {hasTasks
                  ? `${doneCount}/${myTodayTasks.length} completadas`
                  : "Sin entregas hoy"}
              </span>
              {nextTaskSummary ? (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${countdownChip(
                    nextTaskSummary.isImminent,
                  )}`}
                >
                  <Timer className="size-2.5" aria-hidden />
                  {nextTaskSummary.detailLabel}
                </span>
              ) : null}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Link
              href="/planner?assignee=mine"
              onClick={collapseIsland}
              className={`inline-flex items-center gap-0.5 rounded-full px-2.5 py-1 text-[10px] font-bold touch-manipulation ${ghost} ${focusRing}`}
            >
              Planificador
              <ArrowUpRight className="size-2.5 opacity-80" aria-hidden />
            </Link>
            {hasTasks ? (
              <Link
                href="/tasks?assignee=mine"
                onClick={collapseIsland}
                className={`inline-flex items-center gap-0.5 rounded-full px-2.5 py-1 text-[10px] font-bold touch-manipulation ${ghost} ${focusRing}`}
              >
                Ir a tareas
                {extraTaskCount > 0 ? ` (+${extraTaskCount})` : ""}
                <ArrowUpRight className="size-2.5 opacity-80" aria-hidden />
              </Link>
            ) : null}
            {showMetaSyncControl && metaSync ? (
              <IslandMetaSyncButton
                metaSync={metaSync}
                ghost={ghost}
                disabled={metaSyncBusy}
                compact={false}
              />
            ) : null}
          </div>
        </div>
        {metaSync && (metaSync.linkedCount ?? 0) > 0 ? (
          <p className={`-mt-1 text-[10px] ${faint}`}>{metaSync.lastSyncLabel}</p>
        ) : null}
      {hasTasks ? (
        <motion.ul
          variants={LIST_CONTAINER_VARIANTS}
          initial="hidden"
          animate="visible"
          className="space-y-2"
        >
          {expandedTasks.map((task) => {
            const client = clients.find((c) => c.id === task.clientId);
            const palette = client
              ? CLIENT_PALETTES[client.palette] ?? CLIENT_PALETTES.amber
              : CLIENT_PALETTES.amber;
            return (
              <IslandAgendaTaskRow
                key={task.id}
                task={task}
                client={client}
                accentColor={palette.accent}
                focusRing={focusRing}
                textPrimary={textPrimary}
                muted={muted}
                rowSurface="dynamic-island-agenda-row"
                rowSurfaceHover=""
                reducedMotion={Boolean(reducedMotion)}
                onCollapseIsland={collapseIsland}
              />
            );
          })}
        </motion.ul>
      ) : (
        <div className={`rounded-[1.125rem] px-3.5 py-3.5 text-xs ${inset} ${muted}`}>
          Día despejado.{" "}
          <Link href="/tasks?assignee=mine" onClick={collapseIsland} className={linkText}>
            Ver backlog →
          </Link>
        </div>
      )}

      {metaSync && (metaSync.linkedCount ?? 0) > 0 && (
        <div className={`rounded-[1.125rem] px-3.5 py-3 text-[11px] space-y-2 ${inset}`}>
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
        {!agendaHoverDismissable ? (
          <motion.button
            type="button"
            onClick={collapseIsland}
            aria-label="Contraer agenda"
            className="flex w-full cursor-pointer items-center justify-center rounded-2xl py-1 touch-manipulation"
            whileTap={reducedMotion ? undefined : { scale: 0.98 }}
            transition={MOTION_SPRINGS.islandPress}
          >
            <span className={`h-1 w-9 rounded-full ${handle}`} aria-hidden />
          </motion.button>
        ) : null}
      </div>
    </motion.div>
  );
}