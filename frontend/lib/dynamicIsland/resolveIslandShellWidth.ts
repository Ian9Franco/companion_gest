import type { ExpandedMode } from "./islandStateMachine";
import {
  AGENDA_WIDTH_PX,
  COMPACT_WIDTH_PX,
  DESKTOP_COMPACT_WIDTH_PX,
  HOVER_WIDTH_PX,
  MENU_WIDTH_PX,
  NEWTASK_WIDTH_PX,
  NOTIFICATION_COMPACT_WIDTH_PX,
  SEARCH_WIDTH_PX,
  SPOTIFY_WIDTH_PX,
} from "./islandConstants";

export function resolveIslandShellWidth(input: {
  expandedMode: ExpandedMode | null;
  hoverWidened: boolean;
  hasNotificationActivity?: boolean;
  desktop?: boolean;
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
    default:
      if (input.hasNotificationActivity) return NOTIFICATION_COMPACT_WIDTH_PX;
      if (input.hoverWidened) return HOVER_WIDTH_PX;
      return input.desktop ? DESKTOP_COMPACT_WIDTH_PX : COMPACT_WIDTH_PX;
  }
}
