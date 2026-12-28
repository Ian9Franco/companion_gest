import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  session,
  fetchStoriesViaInstaGapi,
  currentDb,
  logRun,
  recordSuccess,
  getUsage,
} = vi.hoisted(() => ({
  session: vi.fn(),
  fetchStoriesViaInstaGapi: vi.fn(),
  currentDb: { value: null as unknown },
  logRun: vi.fn(async () => {}),
  recordSuccess: vi.fn(async (state: { usedUnits: number; quotaLimit: number }) => ({
    alertJustTriggered: false,
    state: { ...state, usedUnits: state.usedUnits + 1 },
  })),
  getUsage: vi.fn(async () => ({
    provider: "instagapi",
    periodMonth: "2026-12",
    unitType: "requests",
    usedUnits: 1,
    quotaLimit: 30,
    alertThresholdPct: 80,
    alertTriggeredAt: null,
    consecutiveFailures: 0,
    circuitOpenUntil: null,
    lastError: null,
    lastSuccessAt: null,
  })),
}));

vi.mock("@/lib/meta/serverAuth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/meta/serverAuth")>()),
  metaFlavorMemberSession: session,
}));

vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdminClient: () => currentDb.value,
}));

vi.mock("@/lib/instagram-providers/providers/instagapi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/instagram-providers/providers/instagapi")>()),
  fetchStoriesViaInstaGapi,
}));

vi.mock("@/lib/instagram-providers", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/instagram-providers")>()),
  createSupabaseUsageStore: () => ({
    getUsage,
    recordSuccess,
    recordFailure: async (state: unknown) => state,
    logRun,
  }),
}));

const competitorRow = {
  id: "comp-1",
  client_id: "client-1",
  flavor_id: "companion",
  instagram_username: "rival",
};

function makeDb(
  options: {
    flavorId?: string;
    clientFlavorId?: string;
    recentRun?: { created_at: string } | null;
    quotaExhausted?: boolean;
    missingCompetitor?: boolean;
    updateError?: { message: string; code?: string } | null;
  } = {},
) {
  const update = vi.fn(async () => ({ error: options.updateError ?? null }));
  const db = {
    from: (table: string) => {
      if (table === "clients") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: "client-1",
                  flavor_id: options.clientFlavorId ?? options.flavorId ?? "companion",
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "client_competitors") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: options.missingCompetitor ? null : competitorRow,
                  error: options.missingCompetitor ? null : null,
                }),
              }),
            }),
          }),
          update: () => ({
            eq: () => ({
              eq: () => update(),
            }),
          }),
        };
      }
      if (table === "instagram_extraction_runs") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                eq: () => ({
                  order: () => ({
                    limit: () => ({
                      maybeSingle: async () => ({
                        data: options.recentRun ?? null,
                        error: null,
                      }),
                    }),
                  }),
                }),
              }),
            }),
          }),
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  };
  currentDb.value = db;
  session.mockResolvedValue({
    flavor: options.flavorId ?? "companion",
    supabase: db,
    db,
    uid: "user-test",
  });

  if (options.quotaExhausted) {
    getUsage.mockResolvedValueOnce({
      provider: "instagapi",
      periodMonth: "2026-12",
      unitType: "requests",
      usedUnits: 30,
      quotaLimit: 30,
      alertThresholdPct: 80,
      alertTriggeredAt: null,
      consecutiveFailures: 0,
      circuitOpenUntil: null,
      lastError: null,
      lastSuccessAt: null,
    });
  } else {
    getUsage.mockResolvedValue({
      provider: "instagapi",
      periodMonth: "2026-12",
      unitType: "requests",
      usedUnits: 1,
      quotaLimit: 30,
      alertThresholdPct: 80,
      alertTriggeredAt: null,
      consecutiveFailures: 0,
      circuitOpenUntil: null,
      lastError: null,
      lastSuccessAt: null,
    });
  }

  return { update };
}

const ctx = {
  params: Promise.resolve({ clientId: "client-1", competitorId: "comp-1" }),
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("INSTAGAPI_API_KEY", "test-key");
  fetchStoriesViaInstaGapi.mockResolvedValue({
    stories: [{ id: "st-1", media_type: "STORY", thumbnail_url: "https://cdn/st.jpg" }],
    unitsConsumed: 1,
  });
});

afterEach(() => vi.unstubAllEnvs());

describe("competitor stories POST", () => {
  it("returns 404 when client flavor does not match session", async () => {
    makeDb({ flavorId: "companion", clientFlavorId: "palo-alto" });
    const { POST } = await import(
      "@/app/api/clients/[clientId]/competitors/[competitorId]/stories/route"
    );
    const res = await POST(new NextRequest("http://localhost/stories", { method: "POST" }), ctx);
    expect(res.status).toBe(404);
    expect(fetchStoriesViaInstaGapi).not.toHaveBeenCalled();
  });

  it("returns 404 when competitor is missing", async () => {
    makeDb({ missingCompetitor: true });
    const { POST } = await import(
      "@/app/api/clients/[clientId]/competitors/[competitorId]/stories/route"
    );
    const res = await POST(new NextRequest("http://localhost/stories", { method: "POST" }), ctx);
    expect(res.status).toBe(404);
    expect(fetchStoriesViaInstaGapi).not.toHaveBeenCalled();
  });

  it("blocks InstaGapi when monthly quota is exhausted", async () => {
    makeDb({ quotaExhausted: true });
    const { POST } = await import(
      "@/app/api/clients/[clientId]/competitors/[competitorId]/stories/route"
    );
    const res = await POST(new NextRequest("http://localhost/stories", { method: "POST" }), ctx);
    expect(res.status).toBe(429);
    expect((await res.json()).error).toMatch(/Cupo mensual/);
    expect(fetchStoriesViaInstaGapi).not.toHaveBeenCalled();
  });

  it("enforces 12h per-competitor cooldown", async () => {
    makeDb({ recentRun: { created_at: new Date().toISOString() } });
    const { POST } = await import(
      "@/app/api/clients/[clientId]/competitors/[competitorId]/stories/route"
    );
    const res = await POST(new NextRequest("http://localhost/stories", { method: "POST" }), ctx);
    expect(res.status).toBe(429);
    expect((await res.json()).cooldown).toBe(true);
    expect(fetchStoriesViaInstaGapi).not.toHaveBeenCalled();
  });

  it("fetches stories, caches them, and logs run with competitorId", async () => {
    const { update } = makeDb();
    const { POST } = await import(
      "@/app/api/clients/[clientId]/competitors/[competitorId]/stories/route"
    );
    const res = await POST(new NextRequest("http://localhost/stories", { method: "POST" }), ctx);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.stories).toHaveLength(1);
    expect(json.storiesNote).toBeNull();
    expect(fetchStoriesViaInstaGapi).toHaveBeenCalledWith("rival");
    expect(update).toHaveBeenCalled();
    expect(logRun).toHaveBeenCalledWith(
      expect.objectContaining({
        competitorId: "comp-1",
        clientId: "client-1",
        flavorId: "companion",
        provider: "instagapi",
        status: "success",
      }),
    );
  });

  it("caches empty stories with a note", async () => {
    fetchStoriesViaInstaGapi.mockResolvedValueOnce({ stories: [], unitsConsumed: 1 });
    makeDb();
    const { POST } = await import(
      "@/app/api/clients/[clientId]/competitors/[competitorId]/stories/route"
    );
    const json = await (
      await POST(new NextRequest("http://localhost/stories", { method: "POST" }), ctx)
    ).json();
    expect(json.ok).toBe(true);
    expect(json.stories).toEqual([]);
    expect(json.storiesNote).toBe("Sin historias activas en las últimas 24 h.");
  });

  it("still returns stories when Supabase schema cache lags on update", async () => {
    makeDb({
      updateError: {
        message: "Could not find the stories column in the schema cache",
        code: "PGRST204",
      },
    });
    const { POST } = await import(
      "@/app/api/clients/[clientId]/competitors/[competitorId]/stories/route"
    );
    const json = await (
      await POST(new NextRequest("http://localhost/stories", { method: "POST" }), ctx)
    ).json();
    expect(json.ok).toBe(true);
    expect(json.cacheWarning).toBeTruthy();
    expect(json.stories).toHaveLength(1);
  });
});