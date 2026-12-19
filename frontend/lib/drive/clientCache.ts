import type { Entry, Overview } from "@/lib/teamDrive";

export type DriveConfig = Overview & { managed: boolean };

export type DriveSavedLocation = {
  spaceId: string;
  path: { id: string; name: string }[];
};

const OVERVIEW_TTL_MS = 5 * 60 * 1000;
const LIST_TTL_MS = 5 * 60 * 1000;
const MAX_PREVIEW_CACHE_ITEMS = 12;
const MAX_PREVIEW_CACHE_BYTES = 25 * 1024 * 1024;
const SESSION_KEY_PREFIX = "companion.drive.overview.v1.";
const SESSION_LIST_PREFIX = "companion.drive.list.v1.";

const overviewCache = new Map<string, { ts: number; data: DriveConfig }>();
const overviewInFlight = new Map<string, Promise<DriveConfig>>();
const listCache = new Map<string, { ts: number; entries: Entry[] }>();
const previewBlobCache = new Map<string, { blob: Blob; bytes: number; ts: number }>();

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
  const key = driveListCacheKey(flavor, spaceId, parentId);
  const mem = listCache.get(key);
  if (mem && Date.now() - mem.ts <= LIST_TTL_MS) return mem.entries;
  if (typeof window === "undefined") return mem?.entries;
  try {
    const raw = window.sessionStorage.getItem(SESSION_LIST_PREFIX + key);
    if (!raw) return mem?.entries;
    const parsed = JSON.parse(raw) as { ts: number; entries: Entry[] };
    if (Date.now() - parsed.ts > LIST_TTL_MS) return undefined;
    listCache.set(key, parsed);
    return parsed.entries;
  } catch {
    return mem?.entries;
  }
}

export function setCachedDriveList(
  flavor: string,
  spaceId: string,
  parentId: string,
  entries: Entry[],
): void {
  const key = driveListCacheKey(flavor, spaceId, parentId);
  const record = { ts: Date.now(), entries };
  listCache.set(key, record);
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SESSION_LIST_PREFIX + key, JSON.stringify(record));
  } catch {
    /* ignore quota errors */
  }
}

/** Invalida una carpeta puntual, todo un espacio o todo el flavor tras mutaciones. */
export function invalidateDriveSpaceCache(
  flavor: string,
  spaceId?: string,
  parentId?: string,
): void {
  const removeMatching = (prefix: string) => {
    for (const key of listCache.keys()) {
      if (key.startsWith(prefix)) listCache.delete(key);
    }
    if (typeof window !== "undefined") {
      try {
        const storagePrefix = SESSION_LIST_PREFIX + prefix;
        const toDelete: string[] = [];
        for (let i = 0; i < window.sessionStorage.length; i++) {
          const k = window.sessionStorage.key(i);
          if (k && k.startsWith(storagePrefix)) toDelete.push(k);
        }
        for (const k of toDelete) window.sessionStorage.removeItem(k);
      } catch {
        /* ignore */
      }
    }
  };

  if (!spaceId) {
    removeMatching(`${flavor}:`);
    return;
  }
  if (parentId !== undefined) {
    const key = driveListCacheKey(flavor, spaceId, parentId);
    listCache.delete(key);
    if (typeof window !== "undefined") {
      try {
        window.sessionStorage.removeItem(SESSION_LIST_PREFIX + key);
      } catch {
        /* ignore */
      }
    }
    return;
  }
  removeMatching(`${flavor}:${spaceId}:`);
}

export function saveLastDriveLocation(prefix: string, loc: DriveSavedLocation | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!loc) window.localStorage.removeItem(prefix + "lastLocation");
    else window.localStorage.setItem(prefix + "lastLocation", JSON.stringify(loc));
  } catch {
    /* ignore */
  }
}

export function readLastDriveLocation(prefix: string): DriveSavedLocation | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(prefix + "lastLocation");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DriveSavedLocation;
    if (!parsed || typeof parsed.spaceId !== "string" || !Array.isArray(parsed.path)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function previewKey(flavor: string, spaceId: string, itemId: string): string {
  return `${flavor}:${spaceId}:${itemId}`;
}

export function getCachedDrivePreviewBlob(
  flavor: string,
  spaceId: string,
  itemId: string,
): Blob | undefined {
  const key = previewKey(flavor, spaceId, itemId);
  const entry = previewBlobCache.get(key);
  if (!entry) return undefined;
  entry.ts = Date.now();
  return entry.blob;
}

export function setCachedDrivePreviewBlob(
  flavor: string,
  spaceId: string,
  itemId: string,
  blob: Blob,
): void {
  if (blob.size <= 0 || blob.size > 10 * 1024 * 1024) return;
  const key = previewKey(flavor, spaceId, itemId);
  previewBlobCache.set(key, { blob, bytes: blob.size, ts: Date.now() });

  let totalBytes = 0;
  for (const item of previewBlobCache.values()) totalBytes += item.bytes;

  if (previewBlobCache.size > MAX_PREVIEW_CACHE_ITEMS || totalBytes > MAX_PREVIEW_CACHE_BYTES) {
    const ordered = Array.from(previewBlobCache.entries()).sort((a, b) => a[1].ts - b[1].ts);
    for (const [oldKey, oldVal] of ordered) {
      if (previewBlobCache.size <= MAX_PREVIEW_CACHE_ITEMS && totalBytes <= MAX_PREVIEW_CACHE_BYTES) {
        break;
      }
      previewBlobCache.delete(oldKey);
      totalBytes -= oldVal.bytes;
    }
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
