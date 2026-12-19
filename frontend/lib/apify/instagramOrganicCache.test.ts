import { describe, expect, it } from "vitest";
import { cacheRowToPayload, mapCacheRow } from "@/lib/apify/instagramOrganicCache";

describe("cacheRowToPayload", () => {
  it("marks stale username", () => {
    const row = mapCacheRow({
      client_id: "c1",
      flavor_id: "palo-alto",
      instagram_username: "old.handle",
      posts_limit: 4,
      posts: [{ id: "1" }],
      stories: [],
      hints: [],
      sync_status: "idle",
      updated_at: new Date().toISOString(),
    });
    const payload = cacheRowToPayload(row, { username: "new.handle" });
    expect(payload.staleUsername).toBe(true);
    expect(payload.posts).toHaveLength(0);
  });

  it("returns cached posts when username matches", () => {
    const row = mapCacheRow({
      client_id: "c1",
      flavor_id: "palo-alto",
      instagram_username: "ian.franco._",
      posts_limit: 4,
      posts: [{ id: "1", caption: "hola" }],
      stories: [],
      hints: [],
      sync_status: "idle",
      last_synced_at: "2025-01-01T12:00:00.000Z",
      updated_at: "2025-01-01T12:00:00.000Z",
    });
    const payload = cacheRowToPayload(row, { username: "ian.franco._" });
    expect(payload.cached).toBe(true);
    expect(payload.posts).toHaveLength(1);
    expect(payload.fetchedAt).toBe("2025-01-01T12:00:00.000Z");
  });
});