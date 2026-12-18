"use client";

import { AnimatePresence } from "framer-motion";
import { useMemo } from "react";
import { islandContentVariants } from "@/lib/dynamicIsland/islandContentVariants";
import {
  ISLAND_OPEN_NEWTASK_EVENT,
  ISLAND_OPEN_SEARCH_EVENT,
} from "@/lib/dynamicIsland/islandConstants";
import { useIslandState } from "@/lib/dynamicIsland/useIslandState";
import { IslandAgendaPanel } from "@/components/dynamicIsland/IslandAgendaPanel";
import { IslandCompact } from "@/components/dynamicIsland/IslandCompact";
import { IslandPeekAgenda } from "@/components/dynamicIsland/IslandPeekAgenda";
import { IslandQuickTaskPanel } from "@/components/dynamicIsland/IslandQuickTaskPanel";
import { IslandSearchPanel } from "@/components/dynamicIsland/IslandSearchPanel";
import { IslandShell } from "@/components/dynamicIsland/IslandShell";
import { IslandSpotifyPanel } from "@/components/dynamicIsland/IslandSpotifyPanel";
import { buildIslandUi } from "@/components/dynamicIsland/islandUiClasses";

export { ISLAND_OPEN_SEARCH_EVENT, ISLAND_OPEN_NEWTASK_EVENT };

/**
 * Dynamic Island de una sola píldora (estilo iOS):
 * anclaje estable de 44px; shell absoluto; prioridad Meta; paneles agenda / Spotify / búsqueda / tarea rápida.
 */
export function TodayDynamicIsland() {
  const state = useIslandState();
  const {
    currentUser,
    resolvedTheme,
    expandedMode,
    hoverWidened,
    hoverPeek,
    isExpanded,
    expandedContentHeight,
    reducedMotion,
    islandRef,
    contentMeasureRef,
    setHoverWidened,
    collapseIsland,
    setMode,
    incompleteCount,
    doneCount,
    myTodayTasks,
    incompleteTasks,
    isClient,
  } = state;

  const ui = useMemo(() => buildIslandUi(resolvedTheme), [resolvedTheme]);
  const contentVariants = useMemo(
    () => islandContentVariants(Boolean(reducedMotion)),
    [reducedMotion],
  );

  if (!currentUser) return null;

  return (
    <IslandShell
      islandRef={islandRef}
      contentMeasureRef={contentMeasureRef}
      expandedMode={expandedMode}
      hoverWidened={hoverWidened}
      hoverPeek={hoverPeek}
      isExpanded={isExpanded}
      expandedContentHeight={expandedContentHeight}
      reducedMotion={Boolean(reducedMotion)}
      pillClasses={ui.pillClasses}
      pillShadow={ui.pillShadow}
      textPrimary={ui.textPrimary}
      onHoverChange={setHoverWidened}
      onBackdropClose={collapseIsland}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {expandedMode === "agenda" ? (
          <IslandAgendaPanel ui={ui} state={state} contentVariants={contentVariants} />
        ) : hoverPeek ? (
          <IslandPeekAgenda
            ui={ui}
            incompleteCount={incompleteCount}
            doneCount={doneCount}
            total={myTodayTasks.length}
            incompleteTasks={incompleteTasks}
            onOpenAgenda={() => setMode("agenda")}
            contentVariants={contentVariants}
          />
        ) : expandedMode === "spotify" ? (
          <IslandSpotifyPanel ui={ui} state={state} contentVariants={contentVariants} />
        ) : expandedMode === "search" ? (
          <IslandSearchPanel ui={ui} state={state} contentVariants={contentVariants} />
        ) : expandedMode === "newtask" ? (
          <IslandQuickTaskPanel ui={ui} state={state} contentVariants={contentVariants} />
        ) : (
          <IslandCompact
            ui={ui}
            state={state}
            contentVariants={contentVariants}
            timeReady={isClient}
          />
        )}
      </AnimatePresence>
    </IslandShell>
  );
}