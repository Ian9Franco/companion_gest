import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  session,
  loadMetaCredentialState,
  fetchIgMediaAndStoriesByUsername,
  syncClientInstagramOrganic,
  fetchInstagramOrganicBatchViaApify,
  apifyInstagramConfigured,
  currentDb,
} = vi.hoisted(() => ({
  session: vi.fn(),
  loadMetaCredentialState: vi.fn(),
  fetchIgMediaAndStoriesByUsername: vi.fn(),
  syncClientInstagramOrganic: vi.fn(),
  fetchInstagramOrganicBatchViaApify: vi.fn(),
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

vi.mock("@/lib/meta/credentials", () => ({ loadMetaCredentialState }));

vi.mock("@/lib/meta/organicMediaGraph", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/meta/organicMediaGraph")>()),
  fetchIgMediaAndStoriesByUsername,
}));

vi.mock("@/lib/apify/instagramOrganic", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/apify/instagramOrganic")>()),
  apifyInstagramConfigured,
  fetchInstagramOrganicBatchViaApify,
}));

vi.mock("@/lib/apify/syncClientInstagramOrganic", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/apify/syncClientInstagramOrganic")>()),
  syncClientInstagramOrganic,
}));

function makeDb() {
  const upsert = vi.fn(async () => ({ error: null }));
  const clientsQuery = {
    eq: () => clientsQuery,
    is: () => clientsQuery,
    limit: async () => ({
      data: [
        {
          id: "client-1",
          flavor_id: "flavor-under-test",
          website_url: null,
          dossier: {
            socialLinks: [{ platform: "Instagram", url: "https://instagram.com/acme" }],
          },
        },
      ],
      error: null,
    }),
  };
  const db = {
    rpc: async () => ({ data: true, error: null }),
    from: (table: string) => {
      if (table === "clients") return { select: () => clientsQuery };
      if (table === "client_instagram_organic_cache") return { upsert };
      throw new Error(`unexpected table ${table}`);
    },
  };
  return { db, upsert };
}

function selectFlavor(flavor: string) {
  const { db, upsert } = makeDb();
  currentDb.value = db;
  session.mockResolvedValue({ db, flavor, supabase: db, uid: "user-test" });
  return { upsert };
}

beforeEach(() => {
  vi.clearAllMocks();
  apifyInstagramConfigured.mockReturnValue(true);
  loadMetaCredentialState.mockResolvedValue({ flavorId: "palo-alto", tokens: ["token"], source: "db" });
  fetchInstagramOrganicBatchViaApify.mockResolvedValue(new Map());
  syncClientInstagramOrganic.mockResolvedValue({ ok: true, lastError: null });
});

describe("sync-all Instagram — flavor routing", () => {
  it("keeps fanger on Apify and never touches Meta Graph", async () => {
    selectFlavor("fanger");
    const { POST } = await import("@/app/api/clients/instagram-organic/sync-all/route");

    const response = await POST();
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.source).toBeUndefined();
    expect(json.runsUsed).toBe(2);
    expect(loadMetaCredentialState).not.toHaveBeenCalled();
    expect(fetchIgMediaAndStoriesByUsername).not.toHaveBeenCalled();
    expect(fetchInstagramOrganicBatchViaApify).toHaveBeenCalledTimes(1);
  });

  it("uses Meta Graph for palo-alto without spending Apify runs", async () => {
    selectFlavor("palo-alto");
    fetchIgMediaAndStoriesByUsername.mockResolvedValue({
      matched: true,
      posts: [{ id: "meta-1" }],
      stories: [],
    });
    const { POST } = await import("@/app/api/clients/instagram-organic/sync-all/route");

    const json = await (await POST()).json();
    expect(json.source).toBe("meta");
    expect(json.synced).toBe(1);
    expect(fetchInstagramOrganicBatchViaApify).not.toHaveBeenCalled();
    expect(syncClientInstagramOrganic).not.toHaveBeenCalled();
  });

  it("uses Meta Graph for the default companion flavor", async () => {
    selectFlavor("companion");
    fetchIgMediaAndStoriesByUsername.mockResolvedValue({
      matched: true,
      posts: [{ id: "meta-1" }],
      stories: [],
    });
    const { POST } = await import("@/app/api/clients/instagram-organic/sync-all/route");

    const json = await (await POST()).json();
    expect(json.source).toBe("meta");
    expect(fetchInstagramOrganicBatchViaApify).not.toHaveBeenCalled();
  });
});
