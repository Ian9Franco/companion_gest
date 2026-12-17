import type { MetaSyncRunStatus } from "@/lib/meta/metaSyncState";

export type IslandPrimaryMode =
  | "meta-sync"
  | "meta-done"
  | "spotify"
  | "today";

export type IslandPriorityInput = {
  metaStatus: MetaSyncRunStatus;
  spotifyEngaged: boolean;
  hasTodayTasks: boolean;
};

/**
 * Chooses what the header Dynamic Island foreground should show.
 * Meta sync wins over Spotify; Spotify wins over the today/agenda pill when engaged.
 */
export function resolveIslandPrimaryMode(input: IslandPriorityInput): IslandPrimaryMode {
  if (input.metaStatus === "running") return "meta-sync";
  if (input.metaStatus === "done") return "meta-done";
  if (input.spotifyEngaged) return "spotify";
  return "today";
}

export function shouldShowMetaEqPeek(input: IslandPriorityInput): boolean {
  return input.metaStatus === "running" && input.spotifyEngaged;
}