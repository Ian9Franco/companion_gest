import type { Entry, Overview } from "@/lib/teamDrive";

export type DriveConfig = Overview & { managed: boolean };

const OVERVIEW_TTL_MS = 5 * 60 * 1000;
const SESSION_KEY_PREFIX = "companion.drive.overview.v1.";

const overviewCache = new Map<string, { ts: number; data: DriveConfig }>();
const overviewInFlight = new Map<string, Promise<DriveConfig>>();
const listCache = new Map<string, Entry[]>();

function sessionStorageKey(flavor: string): string {
  return SESSION_KEY_PREFIX + flavor;
}

export function getCachedDriveOverview(flavor: string): DriveConfig | undefined {
  const mem = overviewCache.get(flavor);
  if (mem && Date.now() - mem.ts <= OVERVIEW_TTL_MS) return mem.data;
  if (typeof window === "undefined") return mem?.data;
  try {
    const raw = window.sessionStorage.getItem(sessionStorageKey(flavor));
    if (!raw) return mem?.data;
    const parsed = JSON.parse(raw) as { ts: number; data: DriveConfig };
    if (Date.now() - parsed.ts > OVERVIEW_TTL_MS) return undefined;
    overviewCache.set(flavor, parsed);
    return parsed.data;
  } catch {
    return mem?.data;
  }
}

export function setCachedDriveOverview(flavor: string, data: DriveConfig): void {
  const entry = { ts: Date.now(), data };
  overviewCache.set(flavor, entry);
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(sessionStorageKey(flavor), JSON.stringify(entry));
  } catch {
    /* ignore quota / privacy mode errors */
  }
}

export function invalidateDriveOverview(flavor: string): void {
  overviewCache.delete(flavor);
  overviewInFlight.delete(flavor);
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(sessionStorageKey(flavor));
  } catch {
    /* ignore */
  }
}

export function driveListCacheKey(
  flavor: string,
  spaceId: string,
  parentId: string,
): string {
  return `${flavor}:${spaceId}:${parentId}`;
}

export function getCachedDriveList(
  flavor: string,
  spaceId: string,
  parentId: string,
): Entry[] | undefined {
  return listCache.get(driveListCacheKey(flavor, spaceId, parentId));
}

export function setCachedDriveList(
  flavor: string,
  spaceId: string,
  parentId: string,
  entries: Entry[],
): void {
  listCache.set(driveListCacheKey(flavor, spaceId, parentId), entries);
}

/** Invalida una carpeta puntual, todo un espacio o todo el flavor tras mutaciones. */
export function invalidateDriveSpaceCache(
  flavor: string,
  spaceId?: string,
  parentId?: string,
): void {
  if (!spaceId) {
    const prefix = `${flavor}:`;
    for (const key of listCache.keys()) {
      if (key.startsWith(prefix)) listCache.delete(key);
    }
    return;
  }
  if (parentId !== undefined) {
    listCache.delete(driveListCacheKey(flavor, spaceId, parentId));
    return;
  }
  const prefix = `${flavor}:${spaceId}:`;
  for (const key of listCache.keys()) {
    if (key.startsWith(prefix)) listCache.delete(key);
  }
}

/** Prefetch compartido de `overview` con deduplicación de requests en vuelo. */
export function warmDriveOverview(flavor: string): Promise<DriveConfig> {
  const existing = overviewInFlight.get(flavor);
  if (existing) return existing;

  const promise = (async () => {
    try {
      const res = await fetch("/api/drive", {
        method: "POST",
        cache: "no-store",
        redirect: "error",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ flavor, action: "overview" }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || "Revisá el acceso al espacio.");
      }
      const data = (await res.json()) as DriveConfig;
      setCachedDriveOverview(flavor, data);
      return data;
    } finally {
      overviewInFlight.delete(flavor);
    }
  })();

  overviewInFlight.set(flavor, promise);
  return promise;
}
