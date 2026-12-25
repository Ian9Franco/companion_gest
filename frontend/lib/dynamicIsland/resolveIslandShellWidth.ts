import type { ExpandedMode } from "./islandStateMachine";
import {
  AGENDA_WIDTH_PX,
  COMPACT_IDLE_WIDTH_PX,
  COMPACT_WIDTH_PX,
  DESKTOP_COMPACT_IDLE_WIDTH_PX,
  DESKTOP_COMPACT_WIDTH_PX,
  HOVER_WIDTH_PX,
  MENU_WIDTH_PX,
  NEWTASK_WIDTH_PX,
  NOTIFICATION_COMPACT_WIDTH_PX,
  SEARCH_WIDTH_PX,
  SPOTIFY_WIDTH_PX,
  SPOTIFY_SATELLITE_WIDTH_PX,
  ISLAND_SPLIT_GAP_PX,
  SPOTIFY_SPLIT_MAIN_EXTRA_SHRINK_PX,
} from "./islandConstants";

export function resolveIslandShellWidth(input: {
  expandedMode: ExpandedMode | null;
  hoverWidened: boolean;
  hasNotificationActivity?: boolean;
  desktop?: boolean;
  hasCompactContent?: boolean;
  spotifySplit?: boolean;
}): number {
  switch (input.expandedMode) {
    case "agenda":
      return AGENDA_WIDTH_PX;
    case "spotify":
      return SPOTIFY_WIDTH_PX;
    case "search":
      return SEARCH_WIDTH_PX;
    case "newtask":
      return NEWTASK_WIDTH_PX;
    case "menu":
      return MENU_WIDTH_PX;
    case "api":
      return AGENDA_WIDTH_PX;
    default: {
      if (input.hasNotificationActivity) return NOTIFICATION_COMPACT_WIDTH_PX;
      if (input.hoverWidened) return HOVER_WIDTH_PX;
      const idle = input.hasCompactContent === false;
      let base: number;
      if (input.desktop) {
        base = idle ? DESKTOP_COMPACT_IDLE_WIDTH_PX : DESKTOP_COMPACT_WIDTH_PX;
      } else {
        base = idle ? COMPACT_IDLE_WIDTH_PX : COMPACT_WIDTH_PX;
      }
      if (input.spotifySplit) {
        return Math.max(
          220,
          base -
            SPOTIFY_SATELLITE_WIDTH_PX -
            ISLAND_SPLIT_GAP_PX -
            SPOTIFY_SPLIT_MAIN_EXTRA_SHRINK_PX,
        );
      }
      return base;
    }
  }
}
