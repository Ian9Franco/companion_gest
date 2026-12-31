import { describe, expect, it, vi } from "vitest";
import {
  INSTAGRAM_MEDIA_BUCKET,
  extensionForImageMime,
  isAlreadyPersistedInstagramUrl,
  isLikelyVideoUrl,
  persistCompetitorMediaBatch,
  persistInstagramImage,
  sanitizeStorageSegment,
} from "./persistThumbnail";

function createMockDb(uploadError: Error | null = null) {
  const upload = vi.fn().mockResolvedValue({ error: uploadError });
  const getPublicUrl = vi.fn((path: string) => ({
    data: {
      publicUrl: `https://proj.supabase.co/storage/v1/object/public/${INSTAGRAM_MEDIA_BUCKET}/${path}`,
    },
  }));
  const createBucket = vi.fn().mockResolvedValue({ error: null });
  return {
    upload,
    getPublicUrl,
    createBucket,
    db: {
      storage: {
        from: () => ({ upload, getPublicUrl }),
        createBucket,
      },
    } as unknown as Parameters<typeof persistInstagramImage>[0],
  };
}

describe("persistThumbnail helpers", () => {
  it("detects already persisted bucket URLs", () => {
    expect(
      isAlreadyPersistedInstagramUrl(
        `https://abc.supabase.co/storage/v1/object/public/${INSTAGRAM_MEDIA_BUCKET}/f/clients/c/p-thumb.jpg`,
      ),
    ).toBe(true);
    expect(isAlreadyPersistedInstagramUrl("https://scontent.cdninstagram.com/a.jpg")).toBe(false);
  });

  it("detects video URLs ignoring query params", () => {
    expect(isLikelyVideoUrl("https://cdn.example.com/reel.mp4?oh=123")).toBe(true);
    expect(isLikelyVideoUrl("https://cdn.example.com/photo.jpg?oe=999")).toBe(false);
  });

  it("sanitizes storage segments and maps image MIME types", () => {
    expect(sanitizeStorageSegment("  @ian.franco_/1 ")).toBe("ian_franco_1");
    expect(extensionForImageMime("image/webp; charset=utf-8")).toBe("webp");
    expect(extensionForImageMime("video/mp4")).toBeNull();
  });

  it("uploads image bytes and returns permanent public URL", async () => {
    const mock = createMockDb();
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(new Uint8Array([1, 2, 3, 4]), {
        status: 200,
        headers: { "content-type": "image/jpeg" },
      }),
    );

    const out = await persistInstagramImage(
      mock.db,
      "https://scontent.cdninstagram.com/v/photo.jpg",
      "fanger/clients/c1/posts/p1-thumb",
      { fetchImpl },
    );

    expect(mock.upload).toHaveBeenCalledTimes(1);
    expect(out).toBe(
      `https://proj.supabase.co/storage/v1/object/public/${INSTAGRAM_MEDIA_BUCKET}/fanger/clients/c1/posts/p1-thumb.jpg`,
    );
  });

  it("falls back to original URL when upload fails or response is non-image", async () => {
    const mockFail = createMockDb(new Error("storage down"));
    const fetchImg = vi.fn().mockResolvedValue(
      new Response(new Uint8Array([1, 2]), {
        status: 200,
        headers: { "content-type": "image/png" },
      }),
    );
    const original = "https://scontent.cdninstagram.com/p.png";
    expect(
      await persistInstagramImage(mockFail.db, original, "f/p", { fetchImpl: fetchImg }),
    ).toBe(original);

    const mockOk = createMockDb();
    const fetchHtml = vi.fn().mockResolvedValue(
      new Response("<html>login</html>", {
        status: 200,
        headers: { "content-type": "text/html" },
      }),
    );
    expect(
      await persistInstagramImage(mockOk.db, original, "f/p", { fetchImpl: fetchHtml }),
    ).toBe(original);
    expect(mockOk.upload).not.toHaveBeenCalled();
  });

  it("reuses existing persisted URLs without re-downloading", async () => {
    const mock = createMockDb();
    const fetchImpl = vi.fn();
    const savedThumb = `https://proj.supabase.co/storage/v1/object/public/${INSTAGRAM_MEDIA_BUCKET}/f/competitors/comp1/p1-thumb.jpg`;

    const res = await persistCompetitorMediaBatch(mock.db, {
      flavorId: "f",
      competitorId: "comp1",
      posts: [
        {
          platformPostId: "p1",
          mediaType: "IMAGE",
          thumbnailUrl: "https://scontent.cdninstagram.com/expiring.jpg",
          sourceProvider: "apify",
        },
      ],
      existingPosts: new Map([["p1", { thumbnail: savedThumb }]]),
      options: { fetchImpl },
    });

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(res[0]?.thumbnailUrl).toBe(savedThumb);
  });
});
