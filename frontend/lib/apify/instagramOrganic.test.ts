import { describe, expect, it } from "vitest";
import { mapApifyPostRow, mapApifyStoryRow } from "@/lib/apify/instagramOrganic";

describe("mapApifyPostRow", () => {
  it("maps a typical post row", () => {
    const item = mapApifyPostRow({
      id: "123",
      type: "Image",
      url: "https://www.instagram.com/p/ABC/",
      displayUrl: "https://cdn.example/thumb.webp",
      timestamp: "2025-01-01T00:00:00.000Z",
      caption: "hola",
    });
    expect(item?.id).toBe("123");
    expect(item?.permalink).toContain("instagram.com");
    expect(item?.thumbnail_url).toContain("thumb");
  });

  it("ignores error rows", () => {
    expect(mapApifyPostRow({ error: "no_items" })).toBeNull();
  });
});

describe("mapApifyStoryRow", () => {
  it("tags stories", () => {
    const item = mapApifyStoryRow({
      id: "s1",
      displayUrl: "https://cdn.example/story.jpg",
    });
    expect(item?.media_type).toBe("STORY");
  });
});