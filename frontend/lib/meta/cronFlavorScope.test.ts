import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/cron/meta-sync/route";

const { syncMock, recordMock } = vi.hoisted(() => ({
  syncMock: vi.fn(),
  recordMock: vi.fn(async () => {}),
}));

vi.mock("@/lib/meta/config", () => ({ getCronSecret: () => "test-secret" }));
vi.mock("@/lib/supabase/admin", () => ({ getSupabaseAdminClient: () => ({}) }));
vi.mock("@/lib/meta/sync", () => ({ syncMetaAdMetrics: syncMock }));
vi.mock("@/lib/meta/flavorSyncStatus", () => ({
  recordCronMetaSyncComplete: recordMock,
}));

function cronRequest(query: string, secret = "test-secret") {
  return new NextRequest(`http://localhost/api/cron/meta-sync${query}`, {
    headers: { authorization: `Bearer ${secret}` },
  });
}

beforeEach(() => {
  syncMock.mockReset();
  recordMock.mockClear();
});

describe("GET /api/cron/meta-sync", () => {
  it("requires the cron bearer secret", async () => {
    const response = await GET(cronRequest("?flavorId=fanger", "wrong"));
    expect(response.status).toBe(401);
    expect(syncMock).not.toHaveBeenCalled();
  });

  it("scopes the run to ?flavorId=... and reports skippedFlavors", async () => {
    syncMock.mockResolvedValue({
      configured: true,
      processed: 0,
      succeeded: 0,
      failed: 0,
      rateLimited: false,
      remaining: 0,
      skippedFlavors: ["fanger"],
      accounts: [],
    });

    const response = await GET(cronRequest("?flavorId=fanger&limit=10"));
    expect(response.status).toBe(200);
    expect(syncMock).toHaveBeenCalledWith(
      {},
      { flavor: "fanger" },
      expect.objectContaining({
        days: 7,
        limit: 10,
        enforceAutoSync: true,
        cronFlavorLocks: expect.any(Set),
      }),
    );
    expect(await response.json()).toMatchObject({
      processed: 0,
      skippedFlavors: ["fanger"],
    });
    expect(recordMock).not.toHaveBeenCalled();
  });

  it("keeps all-flavors compatibility when flavorId is omitted", async () => {
    syncMock.mockResolvedValue({
      configured: true,
      processed: 0,
      succeeded: 0,
      failed: 0,
      rateLimited: false,
      remaining: 0,
      skippedFlavors: [],
      accounts: [],
    });

    await GET(cronRequest(""));
    expect(syncMock).toHaveBeenCalledWith(
      {},
      "all-flavors",
      expect.objectContaining({ enforceAutoSync: true, limit: 10 }),
    );
  });
});
