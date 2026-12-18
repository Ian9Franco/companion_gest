import { afterEach, describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  AD_ACCOUNTS_CACHE_TTL_MS,
  clearAdAccountsMemoryCache,
  readCachedAdAccounts,
  refreshCooldownRemainingSec,
  setAdAccountsMemoryCache,
} from "./adAccountsCache";

afterEach(() => clearAdAccountsMemoryCache());

describe("adAccountsCache", () => {
  it("caches env/legacy accounts in memory for 10 minutes", async () => {
    const now = Date.UTC(2026, 11, 18, 12, 0, 0);
    const fakeDb = {} as SupabaseClient;
    setAdAccountsMemoryCache("fanger", [{ id: "act_1", name: "Test" }], now);

    const fresh = await readCachedAdAccounts(fakeDb, "fanger", "env", now + 60_000);
    expect(fresh.isFresh).toBe(true);
    expect(fresh.accounts).toHaveLength(1);

    const stale = await readCachedAdAccounts(
      fakeDb,
      "fanger",
      "env",
      now + AD_ACCOUNTS_CACHE_TTL_MS + 1000,
    );
    expect(stale.isFresh).toBe(false);
  });

  it("enforces 60s refresh cooldown", () => {
    const now = Date.UTC(2026, 11, 18, 12, 0, 0);
    expect(refreshCooldownRemainingSec(now - 15_000, now)).toBe(45);
    expect(refreshCooldownRemainingSec(now - 61_000, now)).toBe(0);
  });
});
