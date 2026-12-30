"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, Droplets, Timer, Waves } from "lucide-react";
import { CLIENT_PALETTES } from "@/lib/types";
import { useLiquidGlassTheme } from "@/lib/liquidGlassTheme";
import { useAmbientBackgroundMode } from "@/lib/ambientBackgroundMode";
import { AGENDA_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import { islandAgendaPanelBodyClass } from "@/lib/dynamicIsland/islandGlass";
import { useIslandMobileViewport } from "@/lib/dynamicIsland/useIslandMobileViewport";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { LIST_CONTAINER_VARIANTS } from "@/lib/motion/presets";
import { IslandAgendaTaskRow } from "./IslandAgendaTaskRow";
import { IslandMetaTools } from "./IslandMetaTools";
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
    dateLabel,
    hasTasks,
    incompleteCount,
    doneCount,
    myTodayTasks,
    expandedTasks,
    extraTaskCount,
    nextTaskSummary,
    collapseIsland,
    reducedMotion,
    agendaHoverDismissable,
  } = state;

  const isModal = mobile && agendaHoverDismissable === false;
  const { enabled: liquidGlass, toggle: toggleLiquidGlass } = useLiquidGlassTheme();
  const { isAsciiLiquid, toggle: toggleAmbientBg } = useAmbientBackgroundMode();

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
            <button
              type="button"
              role="switch"
              aria-checked={liquidGlass}
              onClick={toggleLiquidGlass}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold cursor-pointer transition-all touch-manipulation ${
                liquidGlass
                  ? "liquid-glass-toggle-preview-solid"
                  : "liquid-glass-toggle-preview-glass"
              } ${focusRing}`}
            >
              <Droplets className="size-3 shrink-0" aria-hidden />
              <span>{liquidGlass ? "Sólido" : "Liquid Glass"}</span>
            </button>
            <button
              type="button"
              role="switch"
              aria-checked={isAsciiLiquid}
              onClick={toggleAmbientBg}
              title={
                isAsciiLiquid
                  ? "Volver al fondo Ferrofluido"
                  : "Cambiar al fondo Agua ASCII del login"
              }
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold cursor-pointer transition-all touch-manipulation ${ghost} ${focusRing}`}
            >
              <Waves className="size-3 shrink-0" aria-hidden />
              <span>{isAsciiLiquid ? "Ferrofluido" : "Agua ASCII"}</span>
            </button>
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
        </div>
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

        <IslandMetaTools ui={ui} state={state} />
      </div>
    </motion.div>
  );
}