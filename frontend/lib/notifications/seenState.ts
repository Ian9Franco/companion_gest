const STORAGE_PREFIX = "companion:notif-seen:v1";

export interface NotifSeenState {
  metaIds: string[];
  gitIds: string[];
}

const EMPTY_SEEN: NotifSeenState = { metaIds: [], gitIds: [] };

function keyFor(userId?: string | null): string {
  return userId ? `${STORAGE_PREFIX}:${userId}` : STORAGE_PREFIX;
}

export function loadNotifSeenState(userId?: string | null): NotifSeenState {
  if (typeof window === "undefined") return EMPTY_SEEN;
  try {
    const raw = window.localStorage.getItem(keyFor(userId));
    if (!raw) return EMPTY_SEEN;
    const parsed = JSON.parse(raw) as Partial<NotifSeenState>;
    return {
      metaIds: Array.isArray(parsed.metaIds) ? parsed.metaIds.slice(-300) : [],
      gitIds: Array.isArray(parsed.gitIds) ? parsed.gitIds.slice(-300) : [],
    };
  } catch {
    return EMPTY_SEEN;
  }
}

export function saveNotifSeenState(state: NotifSeenState, userId?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      keyFor(userId),
      JSON.stringify({
        metaIds: Array.from(new Set(state.metaIds)).slice(-300),
        gitIds: Array.from(new Set(state.gitIds)).slice(-300),
      }),
    );
  } catch {
    /* ignore storage quota */
  }
}
