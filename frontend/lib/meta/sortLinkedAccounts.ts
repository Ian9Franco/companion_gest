export type LinkedAccountSortable = {
  lastSyncedAt?: string | null;
};

/** Oldest sync first; never-synced accounts ahead of the queue (matches cron batch ordering). */
export function sortLinkedAccountsBySyncPriority<T extends LinkedAccountSortable>(
  accounts: readonly T[],
): T[] {
  return [...accounts].sort((a, b) => {
    const aMs = a.lastSyncedAt ? Date.parse(a.lastSyncedAt) : Number.NaN;
    const bMs = b.lastSyncedAt ? Date.parse(b.lastSyncedAt) : Number.NaN;
    const aNull = Number.isNaN(aMs);
    const bNull = Number.isNaN(bMs);
    if (aNull !== bNull) return aNull ? -1 : 1;
    if (aNull && bNull) return 0;
    return aMs - bMs;
  });
}