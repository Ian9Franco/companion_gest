export const MONTH_SHORT_ES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
] as const;

export const AGENDA_SEEN_KEY = "companion_island_agenda_seen_v1";
export const TASK_ROTATE_MS = 3_000;

/** Altura de la píldora compacta. El anclaje del header reserva siempre esta altura. */
export const COMPACT_HEIGHT_PX = 44;

/** Satélite Spotify separado (compacto split, estilo iOS). */
export const SPOTIFY_SATELLITE_WIDTH_PX = 68;
export const ISLAND_SPLIT_GAP_PX = 10;
/** Achica más la píldora principal cuando el satélite Spotify está visible. */
export const SPOTIFY_SPLIT_MAIN_EXTRA_SHRINK_PX = 44;

export const COMPACT_WIDTH_PX = 286;
export const COMPACT_IDLE_WIDTH_PX = 268;
export const DESKTOP_COMPACT_WIDTH_PX = 340;
export const DESKTOP_COMPACT_IDLE_WIDTH_PX = 296;
export const NOTIFICATION_COMPACT_WIDTH_PX = 416;
export const HOVER_WIDTH_PX = 400;
export const AGENDA_WIDTH_PX = 468;
export const SPOTIFY_WIDTH_PX = 448;
export const SEARCH_WIDTH_PX = 460;
export const NEWTASK_WIDTH_PX = 420;
export const MENU_WIDTH_PX = 436;

export const AGENDA_PANEL_ID = "dynamic-island-agenda-panel";
export const SPOTIFY_PANEL_ID = "dynamic-island-spotify-panel";
export const SEARCH_PANEL_ID = "dynamic-island-search-panel";
export const NEWTASK_PANEL_ID = "dynamic-island-newtask-panel";
export const MENU_PANEL_ID = "dynamic-island-menu-panel";

export const ISLAND_OPEN_SEARCH_EVENT = "companion:island-open-search";
export const ISLAND_OPEN_NEWTASK_EVENT = "companion:island-open-newtask";
export const ISLAND_OPEN_MENU_EVENT = "companion:island-open-menu";
export const ISLAND_OPEN_NOTIFICATIONS_EVENT = "companion:island-open-notifications";
export const ISLAND_NOTIFICATIONS_OPENED_EVENT = "companion:notifications-opened";
export const ISLAND_OPEN_HISTORY_EVENT = "companion:island-open-history";
