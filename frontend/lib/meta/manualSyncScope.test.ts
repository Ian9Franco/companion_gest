import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { POST as lock } from "@/app/api/meta/sync-lock/route";
import { POST } from "@/app/api/meta/sync/route";

const { session, fetchInsights, syncStructure } = vi.hoisted(() => ({
  session: vi.fn(),
  fetchInsights: vi.fn(async () => []),
  syncStructure: vi.fn(async () => ({ ok: true })),
}));

vi.mock("@/lib/meta/serverAuth", () => ({
  metaFlavorMemberSession: session,
  metaAdminSession: session,
  DriveError: class extends Error {
    status = 403;
    constructor(message: string, status = 403) {
      super(message);
      this.status = status;
    }
  },
}));
vi.mock("@/lib/meta/credentials", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/meta/credentials")>(),
  isMetaAdsConfigured: () => true,
  isMetaAdsConfiguredAsync: async () => true,
}));
vi.mock("@/lib/meta/flavorSyncStatus", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/meta/flavorSyncStatus")>(),
  fetchProfileDisplayName: async () => "Test User",
  acquireMetaSyncLock: async () => ({ flavor_id: "palo-alto", status: "running" }),
  releaseMetaSyncLock: async () => ({ flavor_id: "palo-alto", status: "idle" }),
}));
vi.mock("@/lib/meta/accountGraph", () => ({
  fetchAccountDailyInsights: fetchInsights,
}));
vi.mock("@/lib/meta/structureSync", () => ({ syncMetaCampaignStructure: syncStructure }));

const links = ["palo-alto", "fanger"].map((flavor) => ({
  id: `link-${flavor}`,
  client_id: `client-${flavor}`,
  flavor_id: flavor,
  external_account_id: `account-${flavor}`,
  source: "meta",
  active: true,
}));

function database() {
  const updated = vi.fn();
  const db = {
    from: (table: string) => {
      if (table === "meta_sync_status" || table === "flavor_meta_credentials") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: null, error: null }),
            }),
          }),
          upsert: async () => ({ error: null }),
        };
      }
      return {
        select: () => {
          let rows = links;
          const query = {
            eq(column: keyof (typeof links)[number], value: unknown) {
              rows = rows.filter((row) => row[column] === value);
              return query;
            },
            order: () => query,
            limit: () => query,
            or: () => query,
            maybeSingle: async () => ({
              data: rows[0] ?? null,
              error: null,
            }),
            then(resolve: (result: { data: typeof links; count: number }) => void) {
              resolve({ data: rows, count: rows.length });
            },
          };
          return query;
        },
        update: () => ({ eq: (_column: string, id: string) => updated(id) }),
      };
    },
  };
  return { db, updated };
}

function sync(body: { clientId?: string; linkId?: string; mode?: string } = {}) {
  return POST(new NextRequest("http://localhost/api/meta/sync", {
    method: "POST",
    body: JSON.stringify(body),
  }));
}

describe("manual Meta sync", () => {
  it.each(links)("uses only the active flavor $flavor_id", async (active) => {
    const { db, updated } = database();
    session.mockResolvedValue({
      db,
      supabase: { rpc: async () => ({ data: true, error: null }) },
      flavor: active.flavor_id,
      uid: "user-test",
    });
    fetchInsights.mockClear();

    const response = await sync({ clientId: active.client_id, mode: "client" });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      processed: 1,
      remaining: 1,
      accounts: [{ linkId: active.id }],
    });
    expect(fetchInsights).toHaveBeenCalledTimes(1);
    expect(fetchInsights).toHaveBeenCalledWith(active.external_account_id, expect.any(String), expect.any(String));
    expect(updated.mock.calls).toEqual([[active.id]]);

    const other = links.find((link) => link !== active)!;
    for (const body of [{ clientId: other.client_id }, { linkId: other.id }]) {
      const response = await sync(body);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ processed: 0, remaining: 1, accounts: [] });
    }
    expect(fetchInsights).toHaveBeenCalledTimes(1);
    expect(updated).toHaveBeenCalledTimes(1);
  });
});

describe("manual Meta sync policy", () => {
  function selectFlavor(flavor: string, isAdmin = true) {
    const { db, updated } = database();
    const from = vi.spyOn(db, "from");
    session.mockResolvedValue({
      db,
      supabase: { rpc: async () => ({ data: isAdmin, error: null }) },
      flavor,
      uid: "user-test",
    });
    return { updated, from };
  }

  function acquire(mode: string) {
    return lock(new NextRequest("http://localhost/api/meta/sync-lock", {
      method: "POST",
      body: JSON.stringify({ action: "acquire", mode }),
    }));
  }

  it.each([{}, { clientId: "client-fanger", mode: "all" }])(
    "rejects Fanger sync %j before DB access",
    async (body) => {
      const { from } = selectFlavor("fanger");
      expect((await sync(body)).status).toBe(403);
      expect(from).not.toHaveBeenCalled();
    },
  );

  it("allows Fanger manual batch10 sync and lock (max 10, never all)", async () => {
    selectFlavor("fanger");
    expect((await acquire("batch10")).status).toBe(200);
    expect((await sync({ clientId: "client-fanger", mode: "batch10" })).status).toBe(200);
  });

  it("accepts Fanger client and link requests from older clients", async () => {
    const { updated } = selectFlavor("fanger");
    expect((await sync({ clientId: "client-fanger" })).status).toBe(200);
    expect((await sync({ linkId: "link-fanger" })).status).toBe(200);
    expect(updated.mock.calls).toEqual([["link-fanger"], ["link-fanger"]]);
  });

  it("rejects Fanger all locks before DB access", async () => {
    const { from } = selectFlavor("fanger");
    expect((await acquire("all")).status).toBe(403);
    expect(from).not.toHaveBeenCalled();
  });

  it("allows Fanger to acquire a client lock", async () => {
    selectFlavor("fanger");
    expect((await acquire("client")).status).toBe(200);
  });

  it("rejects Palo Alto batch10 locks and sync requests (auto System User sync)", async () => {
    const { from } = selectFlavor("palo-alto");
    expect((await acquire("batch10")).status).toBe(403);
    expect((await sync({ clientId: "client-palo-alto", mode: "batch10" })).status).toBe(403);
    expect(from).not.toHaveBeenCalled();
  });

  it("allows Palo Alto all locks and sync requests", async () => {
    const { updated } = selectFlavor("palo-alto");
    expect((await acquire("all")).status).toBe(200);
    expect((await sync({ clientId: "client-palo-alto", mode: "all" })).status).toBe(200);
    expect(updated.mock.calls).toEqual([["link-palo-alto"]]);
  });

  it("rejects non-admin Fanger batch10 sync before DB access", async () => {
    const { from } = selectFlavor("fanger", false);
    expect((await sync({ clientId: "client-fanger", mode: "batch10" })).status).toBe(403);
    expect(from).not.toHaveBeenCalled();
  });
});
