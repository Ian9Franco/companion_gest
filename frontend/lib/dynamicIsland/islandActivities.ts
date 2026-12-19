import type { MetaSyncRunStatus } from "@/lib/meta/metaSyncState";
import { resolveIslandPrimaryMode } from "./islandPriority";

export type IslandActivityKind =
  | "meta-sync"
  | "meta-done"
  | "notification"
  | "next-task"
  | "spotify"
  | "today";

export type IslandActivity = {
  kind: IslandActivityKind;
  priority: number;
  /** Actividades breves (sync listo, notificación) pueden expirar solas. */
  expiresAtMs?: number;
};

const PRIORITY: Record<IslandActivityKind, number> = {
  "meta-sync": 100,
  "meta-done": 90,
  notification: 80,
  "next-task": 50,
  spotify: 30,
  today: 10,
};

export const DEFAULT_ACTIVITY_TTL_MS = {
  "meta-done": 3_000,
  notification: 8_000,
} as const;

export type IslandActivityInput = {
  metaStatus: MetaSyncRunStatus;
  hasMetaSync: boolean;
  /** Epoch ms cuando deja de mostrarse meta-done (p. ej. doneShownAt + TTL del provider). */
  metaDoneExpiresAtMs?: number;
  spotifyEngaged?: boolean;
  unreadNotifications?: number;
  hasImminentTask?: boolean;
  nowMs?: number;
};

function pushActivity(
  list: IslandActivity[],
  kind: IslandActivityKind,
  opts?: { expiresAtMs?: number },
): void {
  list.push({
    kind,
    priority: PRIORITY[kind],
    expiresAtMs: opts?.expiresAtMs,
  });
}

function isExpired(activity: IslandActivity, nowMs: number): boolean {
  return activity.expiresAtMs !== undefined && nowMs >= activity.expiresAtMs;
}

/** Lista ordenada (mayor prioridad primero), sin entradas expiradas. */
export function listIslandActivities(
  input: IslandActivityInput,
  nowMs: number = Date.now(),
): IslandActivity[] {
  const activities: IslandActivity[] = [];

  if (input.hasMetaSync && resolveIslandPrimaryMode(input.metaStatus) === "meta-sync") {
    pushActivity(activities, "meta-sync");
  }
  if (input.hasMetaSync && resolveIslandPrimaryMode(input.metaStatus) === "meta-done") {
    pushActivity(activities, "meta-done", {
      expiresAtMs:
        input.metaDoneExpiresAtMs ?? nowMs + DEFAULT_ACTIVITY_TTL_MS["meta-done"],
    });
  }
  if ((input.unreadNotifications ?? 0) > 0) {
    pushActivity(activities, "notification", {
      expiresAtMs: nowMs + DEFAULT_ACTIVITY_TTL_MS.notification,
    });
  }
  if (input.hasImminentTask) {
    pushActivity(activities, "next-task");
  }
  if (input.spotifyEngaged) {
    pushActivity(activities, "spotify");
  }
  let visible = activities
    .filter((a) => !isExpired(a, nowMs))
    .sort((a, b) => b.priority - a.priority);

  if (visible.length === 0) {
    visible = [{ kind: "today", priority: PRIORITY.today }];
  }

  return visible;
}

export function primaryIslandActivity(
  input: IslandActivityInput,
  nowMs?: number,
): IslandActivity {
  const list = listIslandActivities(input, nowMs);
  return list[0] ?? { kind: "today", priority: PRIORITY.today };
}

export function secondaryIslandActivity(
  input: IslandActivityInput,
  nowMs?: number,
): IslandActivity | null {
  const list = listIslandActivities(input, nowMs);
  return list[1] ?? null;
}