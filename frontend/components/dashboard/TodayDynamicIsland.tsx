"use client";

import { AnimatePresence, LayoutGroup } from "framer-motion";
import { useMemo } from "react";
import { useIslandActivityPulse } from "@/lib/dynamicIsland/useIslandActivityPulse";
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
import type { IslandGlowVariant } from "@/lib/dynamicIsland/islandGlass";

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
    metaRunning,
    metaDone,
    spotify,
  } = state;

  const ui = useMemo(() => buildIslandUi(resolvedTheme), [resolvedTheme]);

  const glowVariant = useMemo((): IslandGlowVariant => {
    if (metaRunning) return "meta";
    if (metaDone) return "success";
    if (spotify?.engaged && spotify.media.playing) return "spotify";
    return "default";
  }, [metaDone, metaRunning, spotify?.engaged, spotify?.media.playing]);

  const activityPulseKey = useIslandActivityPulse(glowVariant, expandedMode);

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
      tone={ui.tone}
      glowVariant={glowVariant}
      activityPulseKey={activityPulseKey}
      onHoverChange={setHoverWidened}
      onBackdropClose={collapseIsland}
    >
      <LayoutGroup id="companion-dynamic-island">
      <AnimatePresence initial={false} mode="sync">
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
      </LayoutGroup>
    </IslandShell>
  );
}