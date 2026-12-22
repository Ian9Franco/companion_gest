import { describe, expect, it } from "vitest";
import {
  normalizeInstagramUsername,
  normalizeOrganicMediaItem,
} from "@/lib/meta/organicMediaGraph";

describe("normalizeInstagramUsername", () => {
  it("strips @ and profile URL", () => {
    expect(normalizeInstagramUsername("@ian.franco._")).toBe("ian.franco._");
    expect(
      normalizeInstagramUsername("https://www.instagram.com/ian.franco._/"),
    ).toBe("ian.franco._");
  });
});

describe("normalizeOrganicMediaItem", () => {
  it("uses media_url as thumbnail_url for IMAGE when thumbnail_url is missing", () => {
    const item = normalizeOrganicMediaItem({
      id: "img-1",
      media_type: "IMAGE",
      media_url: "https://cdn.example.com/image.jpg",
    });
    expect(item.thumbnail_url).toBe("https://cdn.example.com/image.jpg");
    expect(item.media_urls).toBeUndefined();
  });

  it("populates thumbnail_url and media_urls from children for CAROUSEL_ALBUM", () => {
    const item = normalizeOrganicMediaItem({
      id: "car-1",
      media_type: "CAROUSEL_ALBUM",
      children: {
        data: [
          { id: "c1", media_type: "IMAGE", media_url: "https://cdn.example.com/1.jpg" },
          { id: "c2", media_type: "VIDEO", thumbnail_url: "https://cdn.example.com/2.jpg" },
        ],
      },
    });
    expect(item.thumbnail_url).toBe("https://cdn.example.com/1.jpg");
    expect(item.media_urls).toEqual([
      "https://cdn.example.com/1.jpg",
      "https://cdn.example.com/2.jpg",
    ]);
  });

  it("prefers explicit thumbnail_url and media_url over children fallback", () => {
    const item = normalizeOrganicMediaItem({
      id: "car-2",
      media_type: "CAROUSEL_ALBUM",
      thumbnail_url: "https://cdn.example.com/thumb.jpg",
      media_url: "https://cdn.example.com/cover.jpg",
      children: {
        data: [{ id: "c1", media_type: "IMAGE", media_url: "https://cdn.example.com/1.jpg" }],
      },
    });
    expect(item.thumbnail_url).toBe("https://cdn.example.com/thumb.jpg");
    expect(item.media_urls).toEqual(["https://cdn.example.com/1.jpg"]);
  });
});