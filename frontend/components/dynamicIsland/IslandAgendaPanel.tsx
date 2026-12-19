"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, LayoutGrid, Megaphone, Timer } from "lucide-react";
import { MetaSyncSwitches } from "@/components/meta/MetaSyncSwitches";
import { IslandSpotifyChip } from "./IslandSpotifyChip";
import { CLIENT_PALETTES } from "@/lib/types";
import { teamMetaRunningLabel } from "@/lib/meta/teamSyncDisplay";
import { AGENDA_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import { islandAgendaPanelBodyClass } from "@/lib/dynamicIsland/islandGlass";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { LIST_CONTAINER_VARIANTS } from "@/lib/motion/presets";
import { IslandExpandedPanel } from "./IslandExpandedPanel";
import { IslandMetaSyncButton } from "./IslandMetaSyncButton";
import { IslandAgendaTaskRow } from "./IslandAgendaTaskRow";
import { IslandTaskCountBadge } from "./IslandTaskCountBadge";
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
    linkText,
    focusRing,
    tone,
    countBadge,
    notifBadge,
    countdownChip,
  } = ui;
  const {
    clients,
    metaSync,
    spotify,
    dateLabel,
    hasTasks,
    incompleteCount,
    doneCount,
    myTodayTasks,
    expandedTasks,
    extraTaskCount,
    nextTaskSummary,
    unreadNotifications,
    showMetaSyncControl,
    metaSyncBusy,
    manualMetaSyncEnabled,
    batchSyncAllowed,
    collapseIsland,
    setMode,
    reducedMotion,
    agendaHoverDismissable,
  } = state;

  return (
    <IslandExpandedPanel
      id={AGENDA_PANEL_ID}
      panelKey="expanded-agenda"
      ariaLabel="Agenda de hoy"
      ui={ui}
      title={
        hasTasks
          ? `${incompleteCount} pendiente${incompleteCount === 1 ? "" : "s"} · ${dateLabel}`
          : `Agenda · ${dateLabel}`
      }
      onCollapse={collapseIsland}
      reducedMotion={Boolean(reducedMotion)}
      showDragHandle={!agendaHoverDismissable}
      contentVariants={contentVariants}
      chromeClassName="px-5 pb-3 pt-2.5"
      bodyClassName={islandAgendaPanelBodyClass()}
      subtitle={
        <motion.div
          layout
          className="flex flex-col gap-2 pt-0.5"
          transition={{ duration: 0.3 }}
        >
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
          </div>
          <p className="flex flex-wrap items-center gap-2">
            {hasTasks ? (
              <IslandTaskCountBadge
                doneCount={doneCount}
                total={myTodayTasks.length}
                badgeClass={countBadge}
                variant={doneCount === myTodayTasks.length ? "done" : "pending"}
              />
            ) : null}
            {showMetaSyncControl && metaSync ? (
              <IslandMetaSyncButton
                metaSync={metaSync}
                ghost={ghost}
                disabled={metaSyncBusy}
                compact={false}
              />
            ) : null}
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
          {metaSync && (metaSync.linkedCount ?? 0) > 0 ? (
            <p className={`text-[10px] ${faint}`}>{metaSync.lastSyncLabel}</p>
          ) : null}
        </motion.div>
      }
      trailing={
        <div className="flex items-center gap-1.5">
          {spotify ? (
            <IslandSpotifyChip
              spotify={spotify}
              onClick={() => setMode("spotify")}
              focusRing={focusRing}
              variant="prominent"
              reducedMotion={Boolean(reducedMotion)}
            />
          ) : null}
          <button
            type="button"
            onClick={() => setMode("menu")}
            aria-label={
              unreadNotifications > 0
                ? `Abrir menú de acceso rápido (${unreadNotifications} avisos sin leer)`
                : "Abrir menú de acceso rápido"
            }
            title="Acceso rápido"
            className={`relative inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full touch-manipulation ${ghost} ${focusRing}`}
          >
            <LayoutGrid className="size-4" aria-hidden />
            {unreadNotifications > 0 ? (
              <span
                aria-hidden
                className={`pointer-events-none absolute -right-0.5 -top-0.5 inline-flex min-w-4 h-4 items-center justify-center rounded-full px-1 text-[9.5px] font-extrabold tabular-nums ${notifBadge}`}
              >
                {unreadNotifications > 9 ? "9+" : unreadNotifications}
              </span>
            ) : null}
          </button>
        </div>
      }
    >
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
    </IslandExpandedPanel>
  );
}