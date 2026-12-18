import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/cron/meta-sync/route";

const { linkRows, disabled, syncMock } = vi.hoisted(() => ({
  linkRows: [] as Array<{ flavor_id: string }>,
  disabled: new Set<string>(),
  syncMock: vi.fn(),
}));

vi.mock("@/lib/meta/config", () => ({ getCronSecret: () => "test-secret" }));
vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdminClient: () => ({
    from(table: string) {
      if (table !== "client_ad_account_links") throw new Error(`unexpected table ${table}`);
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              then: (resolve: (result: { data: unknown; error: null }) => void) =>
                resolve({ data: linkRows, error: null }),
            }),
          }),
        }),
      };
    },
  }),
}));
vi.mock("@/lib/meta/flavorSyncConfig", () => ({
  loadFlavorSyncSwitchesMap: async () => new Map(),
  switchesForFlavor: (_map: Map<string, unknown>, flavorId: string) => ({
    autoSyncEnabled: !disabled.has(flavorId),
    manualSyncEnabled: true,
    disabledByEnv: false,
    pausedReason: null,
  }),
}));
vi.mock("@/lib/meta/sync", () => ({ syncMetaAdMetrics: syncMock }));
vi.mock("@/lib/meta/flavorSyncStatus", () => ({
  recordCronMetaSyncComplete: vi.fn(async () => {}),
}));

function request(query: string) {
  return new NextRequest(`http://localhost/api/cron/meta-sync${query}`, {
    headers: { authorization: "Bearer test-secret" },
  });
}

beforeEach(() => {
  linkRows.length = 0;
  disabled.clear();
  syncMock.mockClear();
});

describe("GET /api/cron/meta-sync?listFlavors=1", () => {
  it("returns active-link flavors with auto sync enabled, sorted, and skipped flavors", async () => {
    linkRows.push(
      { flavor_id: "palo-alto" },
      { flavor_id: "fanger" },
      { flavor_id: "fanger" },
      { flavor_id: "paused-flavor" },
    );
    disabled.add("paused-flavor");

    const response = await GET(request("?listFlavors=1"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      flavors: ["fanger", "palo-alto"],
      skippedFlavors: ["paused-flavor"],
    });
    expect(syncMock).not.toHaveBeenCalled();
  });

  it("returns empty lists when there are no active Meta links", async () => {
    const response = await GET(request("?listFlavors=1"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ flavors: [], skippedFlavors: [] });
  });
});
