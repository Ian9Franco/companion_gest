/**
 * Client-side cache for Meta Ads metrics & structure changes.
 * Only refreshes when a new scheduled sync pass (06:00, 09:00, 13:00, 19:00 ART)
 * has occurred or when a manual sync invalidates the cache.
 */

const PREFIX = "companion_meta_cache:v1:";
export const META_SYNCED_EVENT = "companion:meta-synced";

const SCHEDULED_PASS_HOURS_ART = [6, 9, 13, 19];

type CacheEnvelope<T> = {
  passMarker: string;
  cachedAt: number;
  data: T;
};

const memoryFallback = new Map<string, string>();

function getArtParts(d: Date): { dateStr: string; hour: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hour12: false,
  }).formatToParts(d);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const dateStr = `${get("year")}-${get("month")}-${get("day")}`;
  const hour = Number(get("hour")) % 24;
  return { dateStr, hour };
}

/**
 * Returns an identifier for the most recent scheduled Meta sync pass in ART.
 * While this marker stays the same, cached Meta data does not re-fetch.
 */
export function getLatestScheduledPassMarker(now = new Date()): string {
  try {
    const { dateStr, hour } = getArtParts(now);
    const passedToday = SCHEDULED_PASS_HOURS_ART.filter((h) => h <= hour);
    if (passedToday.length > 0) {
      const latest = passedToday[passedToday.length - 1];
      return `${dateStr}@${String(latest).padStart(2, "0")}`;
    }
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const prev = getArtParts(yesterday);
    const lastHour = SCHEDULED_PASS_HOURS_ART[SCHEDULED_PASS_HOURS_ART.length - 1];
    return `${prev.dateStr}@${String(lastHour).padStart(2, "0")}`;
  } catch {
    return now.toISOString().slice(0, 13);
  }
}

export function readMetaCache<T>(key: string): T | null {
  if (typeof window === "undefined") return null;
  const fullKey = `${PREFIX}${key}`;
  try {
    const raw = window.localStorage.getItem(fullKey) ?? memoryFallback.get(fullKey) ?? null;
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (!parsed || parsed.passMarker !== getLatestScheduledPassMarker()) {
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

export function writeMetaCache<T>(key: string, data: T): void {
  if (typeof window === "undefined") return;
  const fullKey = `${PREFIX}${key}`;
  const envelope: CacheEnvelope<T> = {
    passMarker: getLatestScheduledPassMarker(),
    cachedAt: Date.now(),
    data,
  };
  const serialized = JSON.stringify(envelope);
  memoryFallback.set(fullKey, serialized);
  try {
    window.localStorage.setItem(fullKey, serialized);
  } catch {
    // Ignore storage quota errors; memoryFallback still holds the entry.
  }
}

export function invalidateMetaCache(clientId?: string): void {
  if (typeof window === "undefined") return;
  try {
    const keysToDelete: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(PREFIX)) continue;
      if (!clientId || k.includes(clientId) || k.includes("dashboard-changes:")) {
        keysToDelete.push(k);
      }
    }
    for (const k of keysToDelete) {
      window.localStorage.removeItem(k);
      memoryFallback.delete(k);
    }
  } catch {
    memoryFallback.clear();
  }

  window.dispatchEvent(
    new CustomEvent(META_SYNCED_EVENT, { detail: { clientId } }),
  );
}
