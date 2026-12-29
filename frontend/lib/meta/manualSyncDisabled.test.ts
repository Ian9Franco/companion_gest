import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/meta/sync/route";

const { session } = vi.hoisted(() => ({ session: vi.fn() }));

vi.mock("@/lib/meta/serverAuth", () => ({
  metaFlavorMemberSession: session,
  DriveError: class extends Error {
    status = 403;
    constructor(message: string, status = 403) {
      super(message);
      this.status = status;
    }
  },
}));

function dbWithSwitchRow(row: Record<string, unknown>) {
  return {
    from: (table: string) => {
      if (table === "meta_sync_status") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: row, error: null }),
            }),
          }),
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  };
}

function syncRequest() {
  return new NextRequest("http://localhost/api/meta/sync", {
    method: "POST",
    body: JSON.stringify({ clientId: "client-1" }),
  });
}

afterEach(() => vi.unstubAllEnvs());

describe("manual Meta sync switch", () => {
  it("returns 403 manual_sync_disabled when manual_sync_enabled is false", async () => {
    session.mockResolvedValue({
      db: dbWithSwitchRow({
        flavor_id: "fanger",
        auto_sync_enabled: true,
        manual_sync_enabled: false,
        paused_reason: null,
      }),
      supabase: { rpc: async () => ({ data: false, error: null }) },
      flavor: "fanger",
      uid: "user-test",
    });

    const response = await POST(syncRequest());
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "manual_sync_disabled" });
  });

  it("returns 403 when the flavor is in META_SYNC_DISABLED_FLAVORS", async () => {
    vi.stubEnv("META_SYNC_DISABLED_FLAVORS", "fanger");
    session.mockResolvedValue({
      db: dbWithSwitchRow({
        flavor_id: "fanger",
        auto_sync_enabled: true,
        manual_sync_enabled: true,
        paused_reason: null,
      }),
      supabase: { rpc: async () => ({ data: false, error: null }) },
      flavor: "fanger",
      uid: "user-test",
    });

    const response = await POST(syncRequest());
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "manual_sync_disabled" });
  });
});
