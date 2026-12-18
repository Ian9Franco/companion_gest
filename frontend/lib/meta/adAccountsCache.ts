import type { SupabaseClient } from "@supabase/supabase-js";
import type { MetaAdAccountRow } from "@/lib/meta/graph";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";

export const AD_ACCOUNTS_CACHE_TTL_MS = 10 * 60 * 1000;
export const AD_ACCOUNTS_REFRESH_COOLDOWN_MS = 60 * 1000;

type CacheEntry = {
  accounts: MetaAdAccountRow[];
  cachedAtMs: number;
};

const memoryCache = new Map<string, CacheEntry>();

export function clearAdAccountsMemoryCache(flavor?: string): void {
  if (flavor) memoryCache.delete(flavor);
  else memoryCache.clear();
}

export function setAdAccountsMemoryCache(
  flavor: string,
  accounts: MetaAdAccountRow[],
  nowMs = Date.now(),
): void {
  memoryCache.set(flavor, { accounts, cachedAtMs: nowMs });
}

export async function readCachedAdAccounts(
  db: SupabaseClient,
  flavor: string,
  source: "db" | "env" | "legacy" | "none",
  nowMs = Date.now(),
): Promise<{
  accounts: MetaAdAccountRow[] | null;
  cachedAtMs: number | null;
  isFresh: boolean;
}> {
  if (source === "db") {
    const { data, error } = await db
      .from("flavor_meta_credentials")
      .select("detected_accounts, detected_accounts_at")
      .eq("flavor_id", flavor)
      .eq("status", "active")
      .maybeSingle();

    if (!error && data) {
      const atStr = (data as { detected_accounts_at?: string | null }).detected_accounts_at;
      const rawAccounts = (data as { detected_accounts?: unknown }).detected_accounts;
      const atMs = atStr ? Date.parse(atStr) : Number.NaN;
      if (Array.isArray(rawAccounts) && !Number.isNaN(atMs)) {
        const isFresh = nowMs - atMs < AD_ACCOUNTS_CACHE_TTL_MS;
        return {
          accounts: rawAccounts as MetaAdAccountRow[],
          cachedAtMs: atMs,
          isFresh,
        };
      }
    } else if (error && !isSupabaseSchemaCacheMiss(error)) {
      throw error;
    }
  }

  const mem = memoryCache.get(flavor);
  if (mem) {
    return {
      accounts: mem.accounts,
      cachedAtMs: mem.cachedAtMs,
      isFresh: nowMs - mem.cachedAtMs < AD_ACCOUNTS_CACHE_TTL_MS,
    };
  }

  return { accounts: null, cachedAtMs: null, isFresh: false };
}

export async function writeCachedAdAccounts(
  db: SupabaseClient,
  flavor: string,
  source: "db" | "env" | "legacy" | "none",
  accounts: MetaAdAccountRow[],
  nowMs = Date.now(),
): Promise<void> {
  setAdAccountsMemoryCache(flavor, accounts, nowMs);
  if (source === "db") {
    const { error } = await db
      .from("flavor_meta_credentials")
      .update({
        detected_accounts: accounts,
        detected_accounts_at: new Date(nowMs).toISOString(),
        updated_at: new Date(nowMs).toISOString(),
      })
      .eq("flavor_id", flavor);
    if (error && !isSupabaseSchemaCacheMiss(error)) {
      throw error;
    }
  }
}

export function refreshCooldownRemainingSec(
  cachedAtMs: number | null,
  nowMs = Date.now(),
): number {
  if (cachedAtMs == null) return 0;
  const remainingMs = AD_ACCOUNTS_REFRESH_COOLDOWN_MS - (nowMs - cachedAtMs);
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
}
