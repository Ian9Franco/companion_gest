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
import { IslandApiRelayPanel } from "@/components/dynamicIsland/IslandApiRelayPanel";
import { IslandCompact } from "@/components/dynamicIsland/IslandCompact";
import { IslandMenuPanel } from "@/components/dynamicIsland/IslandMenuPanel";
import { IslandQuickTaskPanel } from "@/components/dynamicIsland/IslandQuickTaskPanel";
import { IslandSearchPanel } from "@/components/dynamicIsland/IslandSearchPanel";
import { IslandShell } from "@/components/dynamicIsland/IslandShell";
import { IslandSpotifyPanel } from "@/components/dynamicIsland/IslandSpotifyPanel";
import { IslandSpotifySatellite } from "@/components/dynamicIsland/IslandSpotifySatellite";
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
    toggleMenu,
    collapseIsland,
    isClient,
    metaRunning,
    metaDone,
    apiActivity,
    hasTasks,
    incompleteCount,
    progress,
    incomingNotification,
    notificationActivityActive,
    spotify,
    toggleSpotify,
  } = state;

  const hasCompactContent =
    metaRunning || metaDone || apiActivity.inFlight > 0 || (hasTasks && incompleteCount > 0);

  const ui = useMemo(() => buildIslandUi(resolvedTheme), [resolvedTheme]);

  const spotifyPlaying = Boolean(spotify?.engaged && spotify.media.playing);
  /** Split solo en píldora compacta (altura 44px); agenda expandida usa satélite en la fila. */
  const spotifyCompactSplit = Boolean(spotifyPlaying && expandedMode === null);
  /** Ocultar chip inline solo cuando el satélite separado (split) muestra la reproducción. */
  const hideInlineSpotify = Boolean(spotifyCompactSplit);
  const glowVariant: IslandGlowVariant = metaRunning
    ? "meta"
    : metaDone
      ? "success"
      : notificationActivityActive
        ? "notification"
        : spotifyPlaying
          ? "spotify"
          : "default";

  const activityPulseKey = useIslandActivityPulse(
    glowVariant,
    expandedMode,
    notificationActivityActive ? incomingNotification?.id ?? "notif" : metaDone ? "meta-done" : null,
  );

  const contentVariants = useMemo(
    () => islandContentVariants(Boolean(reducedMotion)),
    [reducedMotion],
  );

  const liveAnnouncement = useMemo(() => {
    if (metaRunning && progress) {
      return `Sincronizando Meta Ads: ${progress.completed} de ${progress.total} completadas`;
    }
    if (metaDone && progress) {
      return `Sincronización de Meta Ads finalizada: ${progress.succeededCount} de ${progress.total} correctas`;
    }
    if (notificationActivityActive && incomingNotification) {
      return `Nuevo aviso: ${incomingNotification.title}`;
    }
    return "";
  }, [metaRunning, metaDone, progress, notificationActivityActive, incomingNotification]);

  if (!currentUser) return null;

  return (
    <>
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </span>
      <IslandShell
        islandRef={islandRef}
        contentMeasureRef={contentMeasureRef}
        expandedMode={expandedMode}
        isExpanded={isExpanded}
        hasNotificationActivity={notificationActivityActive}
        hasCompactContent={hasCompactContent}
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
        onLongPress={toggleMenu}
        onBackdropClose={collapseIsland}
        spotifySplit={spotifyCompactSplit}
        satellite={
          spotify && spotifyCompactSplit ? (
            <IslandSpotifySatellite
              spotify={spotify}
              onClick={toggleSpotify}
              ui={ui}
              reducedMotion={Boolean(reducedMotion)}
            />
          ) : null
        }
      >
        <LayoutGroup id="companion-dynamic-island">
          <AnimatePresence initial={false} mode="sync">
            {expandedMode === null || expandedMode === "agenda" ? (
              <div key="compact-and-agenda" className="flex w-full min-w-0 flex-col">
                <IslandCompact
                  ui={ui}
                  state={state}
                  contentVariants={contentVariants}
                  timeReady={isClient}
                  hideInlineSpotify={hideInlineSpotify}
                />
                <AnimatePresence initial={false}>
                  {expandedMode === "agenda" ? (
                    <IslandAgendaPanel
                      ui={ui}
                      state={state}
                      contentVariants={contentVariants}
                    />
                  ) : null}
                </AnimatePresence>
              </div>
            ) : expandedMode === "api" ? (
              <IslandApiRelayPanel ui={ui} state={state} contentVariants={contentVariants} />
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
            ) : (
              <IslandQuickTaskPanel ui={ui} state={state} contentVariants={contentVariants} />
            )}
          </AnimatePresence>
        </LayoutGroup>
      </IslandShell>
    </>
  );
}
