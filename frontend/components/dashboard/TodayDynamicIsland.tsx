"use client";

import { AnimatePresence, LayoutGroup } from "framer-motion";
import { useMemo } from "react";
import { useIslandActivityPulse } from "@/lib/dynamicIsland/useIslandActivityPulse";
import { islandContentVariants } from "@/lib/dynamicIsland/islandContentVariants";
import {
  ISLAND_OPEN_HISTORY_EVENT,
  ISLAND_OPEN_MENU_EVENT,
  ISLAND_OPEN_NEWTASK_EVENT,
  ISLAND_OPEN_NOTIFICATIONS_EVENT,
  ISLAND_OPEN_SEARCH_EVENT,
} from "@/lib/dynamicIsland/islandConstants";
import { useIslandState } from "@/lib/dynamicIsland/useIslandState";
import { IslandAgendaPanel } from "@/components/dynamicIsland/IslandAgendaPanel";
import { IslandCompact } from "@/components/dynamicIsland/IslandCompact";
import { IslandMenuPanel } from "@/components/dynamicIsland/IslandMenuPanel";
import { IslandQuickTaskPanel } from "@/components/dynamicIsland/IslandQuickTaskPanel";
import { IslandSearchPanel } from "@/components/dynamicIsland/IslandSearchPanel";
import { IslandShell } from "@/components/dynamicIsland/IslandShell";
import { IslandSpotifyPanel } from "@/components/dynamicIsland/IslandSpotifyPanel";
import { buildIslandUi } from "@/components/dynamicIsland/islandUiClasses";
import type { IslandGlowVariant } from "@/lib/dynamicIsland/islandGlass";

export {
  ISLAND_OPEN_SEARCH_EVENT,
  ISLAND_OPEN_NEWTASK_EVENT,
  ISLAND_OPEN_MENU_EVENT,
  ISLAND_OPEN_NOTIFICATIONS_EVENT,
  ISLAND_OPEN_HISTORY_EVENT,
};

type Props = {
  seasonPaused?: boolean;
  onSeasonPause?: (paused: boolean) => void;
};

/**
 * Dynamic Island de una sola píldora (estilo iOS):
 * anclaje estable de 44px; shell absoluto; prioridad Meta/notificaciones;
 * paneles agenda / menú / Spotify / búsqueda / tarea rápida.
 */
export function TodayDynamicIsland({ seasonPaused, onSeasonPause }: Props = {}) {
  const state = useIslandState();
  const {
    currentUser,
    resolvedTheme,
    expandedMode,
    agendaHoverDismissable,
    isExpanded,
    expandedContentHeight,
    reducedMotion,
    islandRef,
    contentMeasureRef,
    handleShellPointerEnter,
    handleShellPointerLeave,
    collapseIsland,
    isClient,
    metaRunning,
    metaDone,
    notificationActivityActive,
    spotify,
  } = state;

  const ui = useMemo(() => buildIslandUi(resolvedTheme), [resolvedTheme]);

  const glowVariant = useMemo((): IslandGlowVariant => {
    if (metaRunning) return "meta";
    if (metaDone) return "success";
    if (notificationActivityActive) return "notification";
    if (spotify?.engaged && spotify.media.playing) return "spotify";
    return "default";
  }, [metaDone, metaRunning, notificationActivityActive, spotify?.engaged, spotify?.media.playing]);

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
      isExpanded={isExpanded}
      hasNotificationActivity={notificationActivityActive}
      showExpandBackdrop={isExpanded && !agendaHoverDismissable}
      expandedContentHeight={expandedContentHeight}
      reducedMotion={Boolean(reducedMotion)}
      pillClasses={ui.pillClasses}
      pillShadow={ui.pillShadow}
      textPrimary={ui.textPrimary}
      tone={ui.tone}
      glowVariant={glowVariant}
      activityPulseKey={activityPulseKey}
      onShellPointerEnter={handleShellPointerEnter}
      onShellPointerLeave={handleShellPointerLeave}
      onBackdropClose={collapseIsland}
    >
      <LayoutGroup id="companion-dynamic-island">
        <AnimatePresence initial={false} mode="sync">
          {expandedMode === "agenda" ? (
            <IslandAgendaPanel ui={ui} state={state} contentVariants={contentVariants} />
          ) : expandedMode === "menu" ? (
            <IslandMenuPanel
              ui={ui}
              state={state}
              contentVariants={contentVariants}
              seasonPaused={seasonPaused}
              onSeasonPause={onSeasonPause}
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
