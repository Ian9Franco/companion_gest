import { afterEach, describe, expect, it, vi } from "vitest";
import { syncMetaAdMetrics } from "@/lib/meta/sync";

const { fetchInsights, syncStructure, tryLock } = vi.hoisted(() => ({
  fetchInsights: vi.fn(async () => []),
  syncStructure: vi.fn(async () => ({ ok: true, campaignsInMeta: 0, changes: [] })),
  tryLock: vi.fn(async () => ({ flavor_id: "palo-alto" })),
}));

vi.mock("@/lib/meta/credentials", () => ({
  isMetaAdsConfigured: () => true,
  isMetaAdsConfiguredAsync: async () => true,
  getMetaCredentialFlavorIds: () => ["fanger", "palo-alto"],
  getMetaCredentialFlavorIdsAsync: async () => ["fanger", "palo-alto"],
  createMetaGraphRuntime: () => ({ rateLimited: false, peakUsagePct: 0, maxUsagePct: 0, maxRegainSec: 0 }),
  getMetaGraphRuntime: () => ({ rateLimited: false, peakUsagePct: 0, maxUsagePct: 0, maxRegainSec: 0 }),
  withMetaFlavorCredentials: (_flavor: string, run: () => unknown) => run(),
  withMetaFlavorCredentialsAsync: async (_db: unknown, _flavor: string, run: () => unknown) => run(),
  markMetaCredentialInvalid: async () => {},
}));
vi.mock("@/lib/meta/accountGraph", () => ({
  fetchAccountDailyInsights: fetchInsights,
}));
vi.mock("@/lib/meta/structureSync", () => ({
  syncMetaCampaignStructure: syncStructure,
}));
vi.mock("@/lib/meta/flavorSyncStatus", () => ({
  tryAcquireMetaSyncCronLock: tryLock,
}));

type Row = Record<string, unknown>;

function makeDb(links: Row[], statusRows: Row[]) {
  return {
    from(table: string) {
      if (table === "meta_sync_status") {
        return {
          select: () => {
            const q = {
              eq: () => ({
                maybeSingle: async () => ({ data: null, error: null }),
              }),
              then(resolve: (result: { data: Row[]; error: null }) => void) {
                resolve({ data: statusRows, error: null });
              },
            };
            return q;
          },
          upsert: async () => ({ error: null }),
        };
      }
      if (table === "client_ad_account_links") {
        return {
          select: () => {
            let rows = [...links];
            const q = {
              eq(column: string, value: unknown) {
                rows = rows.filter((row) => row[column] === value);
                return q;
              },
              neq(column: string, value: unknown) {
                rows = rows.filter((row) => row[column] !== value);
                return q;
              },
              in(column: string, values: unknown[]) {
                rows = rows.filter((row) => values.includes(row[column]));
                return q;
              },
              order() {
                return q;
              },
              limit(count: number) {
                rows = rows.slice(0, count);
                return q;
              },
              or() {
                return q;
              },
              not() {
                return q;
              },
              then(resolve: (result: { data: Row[]; count: number; error: null }) => void) {
                resolve({ data: rows, count: rows.length, error: null });
              },
            };
            return q;
          },
          update: () => ({ eq: async () => ({ error: null }) }),
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  };
}

const links: Row[] = [
  {
    id: "link-fanger",
    client_id: "client-fanger",
    flavor_id: "fanger",
    external_account_id: "act_fanger",
    source: "meta",
    active: true,
  },
  {
    id: "link-palo-alto",
    client_id: "client-palo-alto",
    flavor_id: "palo-alto",
    external_account_id: "act_palo_alto",
    source: "meta",
    active: true,
  },
];

afterEach(() => {
  vi.unstubAllEnvs();
  fetchInsights.mockClear();
  tryLock.mockClear();
});

describe("cron auto-sync switches", () => {
  it("excludes Fanger before choosing a limited batch even with auto sync enabled", async () => {
    vi.stubEnv("META_SYNC_DISABLED_FLAVORS", "");
    const db = makeDb(links, [
      {
        flavor_id: "fanger",
        auto_sync_enabled: true,
        manual_sync_enabled: true,
        paused_reason: null,
      },
      {
        flavor_id: "palo-alto",
        auto_sync_enabled: true,
        manual_sync_enabled: true,
        paused_reason: null,
      },
    ]);

    const result = await syncMetaAdMetrics(db as never, "all-flavors", {
      days: 7,
      limit: 1,
      cronFlavorLocks: new Set<string>(),
      enforceAutoSync: true,
    });

    expect(result.skippedFlavors).toEqual(["fanger"]);
    expect(result.processed).toBe(1);
    expect(result.succeeded).toBe(1);
    expect(result.accounts.map((account) => account.flavorId)).toEqual(["palo-alto"]);
    expect(tryLock).toHaveBeenCalledTimes(1);
    expect(tryLock).toHaveBeenCalledWith(db, "palo-alto");
    expect(fetchInsights).toHaveBeenCalledTimes(1);
    expect(fetchInsights).toHaveBeenCalledWith(
      "act_palo_alto",
      expect.any(String),
      expect.any(String),
    );
  });

  it("skips a targeted Fanger cron before reading credentials or links", async () => {
    const from = vi.fn();
    const result = await syncMetaAdMetrics({ from } as never, { flavor: "fanger" }, {
      clientId: "client-fanger",
      enforceAutoSync: true,
      cronFlavorLocks: new Set<string>(),
    });
    expect(result).toMatchObject({ processed: 0, skippedFlavors: ["fanger"] });
    expect(from).not.toHaveBeenCalled();
    expect(tryLock).not.toHaveBeenCalled();
    expect(fetchInsights).not.toHaveBeenCalled();
  });

  it("skips every flavor listed in META_SYNC_DISABLED_FLAVORS", async () => {
    vi.stubEnv("META_SYNC_DISABLED_FLAVORS", "fanger,palo-alto");
    const db = makeDb(links, [
      { flavor_id: "fanger", auto_sync_enabled: true, manual_sync_enabled: true },
      { flavor_id: "palo-alto", auto_sync_enabled: true, manual_sync_enabled: true },
    ]);

    const result = await syncMetaAdMetrics(db as never, "all-flavors", {
      days: 7,
      limit: 10,
      cronFlavorLocks: new Set<string>(),
      enforceAutoSync: true,
    });

    expect(result.processed).toBe(0);
    expect(result.skippedFlavors.sort()).toEqual(["fanger", "palo-alto"]);
    expect(tryLock).not.toHaveBeenCalled();
    expect(fetchInsights).not.toHaveBeenCalled();
  });
});
