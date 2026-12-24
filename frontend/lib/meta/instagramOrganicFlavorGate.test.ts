import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const {
  session,
  loadMetaCredentialState,
  fetchIgMediaAndStoriesByUsername,
  fetchIgStoriesByUsername,
  syncClientInstagramOrganic,
  fetchStoriesViaInstaGapi,
  apifyInstagramConfigured,
  currentDb,
} = vi.hoisted(() => ({
  session: vi.fn(),
  loadMetaCredentialState: vi.fn(),
  fetchIgMediaAndStoriesByUsername: vi.fn(),
  fetchIgStoriesByUsername: vi.fn(),
  syncClientInstagramOrganic: vi.fn(),
  fetchStoriesViaInstaGapi: vi.fn(),
  apifyInstagramConfigured: vi.fn(() => true),
  currentDb: { value: null as unknown },
}));

vi.mock("@/lib/meta/serverAuth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/meta/serverAuth")>()),
  metaFlavorMemberSession: session,
  metaSession: session,
}));

vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdminClient: () => currentDb.value,
}));

vi.mock("@/lib/meta/credentials", () => ({
  loadMetaCredentialState,
}));

vi.mock("@/lib/meta/organicMediaGraph", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/meta/organicMediaGraph")>()),
  fetchIgMediaAndStoriesByUsername,
  fetchIgStoriesByUsername,
}));

vi.mock("@/lib/apify/instagramOrganic", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/apify/instagramOrganic")>()),
  apifyInstagramConfigured,
}));

vi.mock("@/lib/apify/syncClientInstagramOrganic", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/apify/syncClientInstagramOrganic")>()),
  syncClientInstagramOrganic,
}));

vi.mock("@/lib/instagram-providers", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/instagram-providers")>()),
  createSupabaseUsageStore: () => ({
    getUsage: async () => ({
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
    }),
    recordSuccess: async (state: { usedUnits: number; quotaLimit: number }) => ({
      alertJustTriggered: false,
      state: { ...state, usedUnits: state.usedUnits + 1 },
    }),
    recordFailure: async (state: unknown) => state,
    logRun: async () => {},
  }),
}));

vi.mock("@/lib/instagram-providers/providers/instagapi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/instagram-providers/providers/instagapi")>()),
  fetchStoriesViaInstaGapi,
}));

const cacheRow = {
  client_id: "client-1",
  flavor_id: "palo-alto",
  instagram_username: "acme",
  posts_limit: 4,
  posts: [
    { id: "p1", media_type: "IMAGE", thumbnail_url: "https://cdn/p1.jpg" },
    { id: "p2", media_type: "IMAGE", thumbnail_url: "https://cdn/p2.jpg" },
  ],
  stories: [{ id: "s1", media_type: "STORY", thumbnail_url: "https://cdn/s1.jpg" }],
  stories_note: null,
  hints: [],
  sync_status: "idle",
  last_sync_source: "manual",
  last_error: null,
  last_synced_at: "2026-12-20T10:00:00.000Z",
  updated_at: "2026-12-20T10:00:00.000Z",
};

function makeDb(
  options: { recentRun?: { created_at: string } | null; flavorId?: string } = {},
) {
  const upsert = vi.fn(async () => ({ error: null }));
  const insert = vi.fn(async () => ({ error: null }));
  const db = {
    from: (table: string) => {
      if (table === "clients") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: "client-1",
                  name: "Acme",
                  flavor_id: options.flavorId ?? "palo-alto",
                  website_url: null,
                  dossier: {
                    socialLinks: [{ platform: "Instagram", url: "https://instagram.com/acme" }],
                  },
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === "client_instagram_organic_cache") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: cacheRow, error: null }),
            }),
          }),
          upsert,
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
          insert,
        };
      }
      if (table === "instagram_provider_usage") {
        return { select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }), upsert };
      }
      throw new Error(`unexpected table ${table}`);
    },
  };
  return { db, upsert, insert };
}

function selectFlavor(flavor: string, options: { recentRun?: { created_at: string } | null } = {}) {
  const { db, upsert, insert } = makeDb({ ...options, flavorId: flavor });
  currentDb.value = db;
  session.mockResolvedValue({ db, flavor, supabase: db, uid: "user-test" });
  return { upsert, insert };
}

function feedRequest(query = "") {
  return new NextRequest(
    `http://localhost/api/clients/client-1/instagram-organic?refresh=1&limit=4${query}`,
  );
}

function storiesRequest(body?: string) {
  return new NextRequest("http://localhost/api/clients/client-1/instagram-stories", {
    method: "POST",
    body,
    headers: body === undefined ? {} : { "content-type": "application/json" },
  });
}

const ctx = { params: Promise.resolve({ clientId: "client-1" }) };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("INSTAGAPI_API_KEY", "test-key");
  apifyInstagramConfigured.mockReturnValue(true);
  loadMetaCredentialState.mockResolvedValue({ flavorId: "palo-alto", tokens: ["token"], source: "db" });
  syncClientInstagramOrganic.mockResolvedValue({
    ok: true,
    cached: false,
    syncing: false,
    posts: [{ id: "apify-1", media_type: "IMAGE", thumbnail_url: "https://cdn/apify.jpg" }],
    stories: [],
    hints: [],
    syncStatus: "idle",
  });
  fetchStoriesViaInstaGapi.mockResolvedValue({
    stories: [{ id: "ig-1", media_type: "STORY", thumbnail_url: "https://cdn/ig.jpg" }],
    unitsConsumed: 1,
  });
});

afterEach(() => vi.unstubAllEnvs());

describe("instagram-organic feed — fanger isolation", () => {
  it("skips Meta Graph entirely and goes straight to Apify", async () => {
    selectFlavor("fanger");
    const { GET } = await import("@/app/api/clients/[clientId]/instagram-organic/route");

    const response = await GET(feedRequest(), ctx);
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.method).toBe("apify");
    expect(loadMetaCredentialState).not.toHaveBeenCalled();
    expect(fetchIgMediaAndStoriesByUsername).not.toHaveBeenCalled();
    expect(syncClientInstagramOrganic).toHaveBeenCalledTimes(1);
  });

  it("does not ask for external confirmation on fanger (no Meta Graph, no gate)", async () => {
    selectFlavor("fanger");
    const { GET } = await import("@/app/api/clients/[clientId]/instagram-organic/route");

    const json = await (await GET(feedRequest(), ctx)).json();
    expect(json.needsExternalConfirm).toBeUndefined();
  });
});

describe("instagram-organic feed — System User confirmation gate", () => {
  it("returns needsExternalConfirm and preserves cached posts when Meta does not match", async () => {
    selectFlavor("palo-alto");
    fetchIgMediaAndStoriesByUsername.mockResolvedValue({ matched: false, posts: [], stories: [] });
    const { GET } = await import("@/app/api/clients/[clientId]/instagram-organic/route");

    const response = await GET(feedRequest(), ctx);
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.needsExternalConfirm).toBe(true);
    expect(json.externalProvider).toBe("apify");
    expect(json.externalConfirmReason).toBe("not_in_business_portfolio");
    expect(json.externalConfirmMessage).toContain("@acme");
    expect(json.externalConfirmMessage).toContain("Meta Business Portfolio");
    expect(json.posts.map((p: { id: string }) => p.id)).toEqual(["p1", "p2"]);
    expect(syncClientInstagramOrganic).not.toHaveBeenCalled();
  });

  it("runs Apify when allowExternalFallback=1 is passed", async () => {
    selectFlavor("palo-alto");
    fetchIgMediaAndStoriesByUsername.mockResolvedValue({ matched: false, posts: [], stories: [] });
    const { GET } = await import("@/app/api/clients/[clientId]/instagram-organic/route");

    const response = await GET(feedRequest("&allowExternalFallback=1"), ctx);
    const json = await response.json();
    expect(json.needsExternalConfirm).toBeUndefined();
    expect(json.method).toBe("apify");
    expect(syncClientInstagramOrganic).toHaveBeenCalledTimes(1);
  });

  it("returns Meta Graph posts directly when the profile matches", async () => {
    selectFlavor("palo-alto");
    fetchIgMediaAndStoriesByUsername.mockResolvedValue({
      matched: true,
      posts: [{ id: "meta-1", media_type: "IMAGE", thumbnail_url: "https://cdn/meta.jpg" }],
      stories: [],
    });
    const { GET } = await import("@/app/api/clients/[clientId]/instagram-organic/route");

    const json = await (await GET(feedRequest(), ctx)).json();
    expect(json.method).toBe("meta");
    expect(json.needsExternalConfirm).toBeUndefined();
    expect(syncClientInstagramOrganic).not.toHaveBeenCalled();
  });

  it("applies the same gate to the default companion flavor", async () => {
    selectFlavor("companion");
    fetchIgMediaAndStoriesByUsername.mockResolvedValue({ matched: false, posts: [], stories: [] });
    const { GET } = await import("@/app/api/clients/[clientId]/instagram-organic/route");

    const json = await (await GET(feedRequest(), ctx)).json();
    expect(json.needsExternalConfirm).toBe(true);
    expect(json.externalProvider).toBe("apify");
    expect(syncClientInstagramOrganic).not.toHaveBeenCalled();
  });

  it("blocks Apify with reason=no_meta_token when the flavor has no Meta token configured", async () => {
    selectFlavor("palo-alto");
    loadMetaCredentialState.mockResolvedValue({ flavorId: "palo-alto", tokens: [], source: "none" });
    const { GET } = await import("@/app/api/clients/[clientId]/instagram-organic/route");

    const response = await GET(feedRequest(), ctx);
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.needsExternalConfirm).toBe(true);
    expect(json.externalProvider).toBe("apify");
    expect(json.externalConfirmReason).toBe("no_meta_token");
    expect(json.externalConfirmMessage).toContain("token de Meta");
    expect(fetchIgMediaAndStoriesByUsername).not.toHaveBeenCalled();
    expect(syncClientInstagramOrganic).not.toHaveBeenCalled();
  });
});

describe("instagram-stories — fanger isolation", () => {
  it("skips Meta Graph and calls InstaGapi", async () => {
    selectFlavor("fanger");
    const { POST } = await import("@/app/api/clients/[clientId]/instagram-stories/route");

    const response = await POST(storiesRequest(), ctx);
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.ok).toBe(true);
    expect(loadMetaCredentialState).not.toHaveBeenCalled();
    expect(fetchIgStoriesByUsername).not.toHaveBeenCalled();
    expect(fetchStoriesViaInstaGapi).toHaveBeenCalledWith("acme");
  });
});

describe("instagram-stories — System User confirmation gate", () => {
  it("handles an empty POST body and returns needsExternalConfirm", async () => {
    selectFlavor("palo-alto");
    fetchIgStoriesByUsername.mockResolvedValue({ matched: false, stories: [] });
    const { POST } = await import("@/app/api/clients/[clientId]/instagram-stories/route");

    const response = await POST(storiesRequest(), ctx);
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.needsExternalConfirm).toBe(true);
    expect(json.externalProvider).toBe("instagapi");
    expect(json.externalConfirmMessage).toContain("InstaGapi");
    expect(fetchStoriesViaInstaGapi).not.toHaveBeenCalled();
  });

  it("runs InstaGapi when allowExternalFallback is true in the body", async () => {
    selectFlavor("palo-alto");
    fetchIgStoriesByUsername.mockResolvedValue({ matched: false, stories: [] });
    const { POST } = await import("@/app/api/clients/[clientId]/instagram-stories/route");

    const response = await POST(
      storiesRequest(JSON.stringify({ allowExternalFallback: true })),
      ctx,
    );
    const json = await response.json();
    expect(json.ok).toBe(true);
    expect(json.needsExternalConfirm).toBeUndefined();
    expect(fetchStoriesViaInstaGapi).toHaveBeenCalledTimes(1);
  });

  it("still enforces the 12h cooldown after confirming", async () => {
    selectFlavor("palo-alto", { recentRun: { created_at: new Date().toISOString() } });
    fetchIgStoriesByUsername.mockResolvedValue({ matched: false, stories: [] });
    const { POST } = await import("@/app/api/clients/[clientId]/instagram-stories/route");

    const response = await POST(
      storiesRequest(JSON.stringify({ allowExternalFallback: true })),
      ctx,
    );
    expect(response.status).toBe(429);
    expect((await response.json()).cooldown).toBe(true);
    expect(fetchStoriesViaInstaGapi).not.toHaveBeenCalled();
  });

  it("returns Meta stories directly when the profile matches", async () => {
    selectFlavor("palo-alto");
    fetchIgStoriesByUsername.mockResolvedValue({
      matched: true,
      stories: [{ id: "meta-s1", media_type: "STORY", thumbnail_url: "https://cdn/meta.jpg" }],
    });
    const { POST } = await import("@/app/api/clients/[clientId]/instagram-stories/route");

    const json = await (await POST(storiesRequest(), ctx)).json();
    expect(json.source).toBe("meta");
    expect(json.needsExternalConfirm).toBeUndefined();
    expect(fetchStoriesViaInstaGapi).not.toHaveBeenCalled();
  });

  it("blocks InstaGapi with reason=no_meta_token when the flavor has no Meta token configured", async () => {
    selectFlavor("palo-alto");
    loadMetaCredentialState.mockResolvedValue({ flavorId: "palo-alto", tokens: [], source: "none" });
    const { POST } = await import("@/app/api/clients/[clientId]/instagram-stories/route");

    const response = await POST(storiesRequest(), ctx);
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.needsExternalConfirm).toBe(true);
    expect(json.externalProvider).toBe("instagapi");
    expect(json.externalConfirmReason).toBe("no_meta_token");
    expect(json.externalConfirmMessage).toContain("token de Meta");
    expect(fetchIgStoriesByUsername).not.toHaveBeenCalled();
    expect(fetchStoriesViaInstaGapi).not.toHaveBeenCalled();
  });
});

describe("meta-message-templates — fanger isolation", () => {
  it("returns 403 without loading Meta credentials or calling Meta Graph", async () => {
    selectFlavor("fanger");
    const { GET } = await import("@/app/api/clients/[clientId]/meta-message-templates/route");

    const response = await GET(
      new NextRequest("http://localhost/api/clients/client-1/meta-message-templates"),
      ctx,
    );
    expect(response.status).toBe(403);
    const json = await response.json();
    expect(json.ok).toBe(false);
    expect(json.needsSystemUserToken).toBe(true);
    expect(loadMetaCredentialState).not.toHaveBeenCalled();
  });
});
