import { describe, expect, it } from "vitest";
import {
  buildShowcaseItemsFromCacheRows,
  formatArgentinaPublishedLabel,
  getArgentinaDateKey,
  isInstagramMediaUrlExpired,
  wrapInstagramMediaProxyUrl,
} from "@/lib/dashboard/showcaseData";

describe("showcaseData", () => {
  it("calculates date key in Argentina timezone (UTC-3)", () => {
    // 2026-12-24 01:30 UTC is 2026-12-23 22:30 in Argentina
    expect(getArgentinaDateKey("2026-12-24T01:30:00Z")).toBe("2026-12-23");
    // 2026-12-24 03:30 UTC is 2026-12-24 00:30 in Argentina
    expect(getArgentinaDateKey("2026-12-24T03:30:00Z")).toBe("2026-12-24");
  });

  it("formats published label as Hoy when matching AR day", () => {
    const now = new Date("2026-12-24T15:00:00Z"); // 2026-12-24 12:00 ART
    const todayRes = formatArgentinaPublishedLabel("2026-12-24T13:20:00Z", now); // 10:20 ART
    expect(todayRes.isToday).toBe(true);
    expect(todayRes.label).toBe("Hoy · 10:20");

    const prevRes = formatArgentinaPublishedLabel("2026-12-24T02:00:00Z", now); // 2026-12-23 23:00 ART
    expect(prevRes.isToday).toBe(false);
    expect(prevRes.label).toContain("23");
    expect(prevRes.label).toContain("23:00");
  });

  it("detects expired Meta/Instagram CDN URLs via hex oe parameter", () => {
    const now = Date.UTC(2026, 11, 24, 12, 0, 0);
    const pastSec = Math.floor((now - 60_000) / 1000).toString(16);
    const futureSec = Math.floor((now + 3600_000) / 1000).toString(16);

    expect(
      isInstagramMediaUrlExpired(`https://scontent.cdninstagram.com/v/a.jpg?oe=${pastSec}`, now),
    ).toBe(true);
    expect(
      isInstagramMediaUrlExpired(`https://scontent.cdninstagram.com/v/a.jpg?oe=${futureSec}`, now),
    ).toBe(false);
    expect(isInstagramMediaUrlExpired("https://example.com/image.jpg", now)).toBe(false);
    expect(isInstagramMediaUrlExpired("", now)).toBe(true);
  });

  it("wraps Instagram/Meta CDN URLs with the internal media proxy", () => {
    const raw = "https://instagram.fepa1-1.fna.fbcdn.net/v/pic.jpg?oe=6FFFFFFF";
    expect(wrapInstagramMediaProxyUrl(raw)).toBe(
      `/api/instagram-organic/media?url=${encodeURIComponent(raw)}`,
    );
    expect(wrapInstagramMediaProxyUrl("https://example.com/pic.jpg")).toBe(
      "https://example.com/pic.jpg",
    );
  });

  it("skips expired items and falls back to valid thumbnail_url when media_url expired", () => {
    const now = new Date("2026-12-24T15:00:00Z"); // 12:00 ART
    const pastOe = Math.floor((now.getTime() - 3600_000) / 1000).toString(16);
    const futureOe = Math.floor((now.getTime() + 3600_000) / 1000).toString(16);

    const result = buildShowcaseItemsFromCacheRows(
      [
        {
          client_id: "c1",
          client_name: "Palo Alto",
          client_palette: "sky",
          stories: [
            {
              id: "expired-only",
              media_type: "STORY",
              media_url: `https://scontent.cdninstagram.com/v/old.mp4?oe=${pastOe}`,
              timestamp: "2026-12-24T14:00:00Z",
            },
            {
              id: "fallback-thumb",
              media_type: "STORY",
              media_url: `https://scontent.cdninstagram.com/v/old-video.mp4?oe=${pastOe}`,
              thumbnail_url: `https://scontent.cdninstagram.com/v/thumb.jpg?oe=${futureOe}`,
              timestamp: "2026-12-24T14:30:00Z",
            },
          ],
          posts: [
            {
              id: "post-valid",
              media_type: "IMAGE",
              media_url: `https://scontent.cdninstagram.com/v/post.jpg?oe=${futureOe}`,
              caption: "Hola mundo",
              timestamp: "2026-12-24T01:00:00Z", // 2026-12-23 22:00 ART
            },
          ],
        },
      ],
      now,
    );

    expect(result.expiredSkipped).toBe(1);
    expect(result.items).toHaveLength(2);
    expect(result.items[0].id).toBe("story-c1-fallback-thumb");
    expect(result.items[0].mediaType).toBe("image");
    expect(result.items[0].isToday).toBe(true);
    expect(result.items[0].mediaUrl).toContain("/api/instagram-organic/media?url=");
    expect(result.items[0].href).toBe("/clients/c1");

    expect(result.items[1].id).toBe("post-c1-post-valid");
    expect(result.items[1].kind).toBe("post");
    expect(result.items[1].isToday).toBe(false);
  });

  it("separates stories, feed posts, and reels into distinct kinds", () => {
    const now = new Date("2026-12-24T15:00:00Z");
    const futureOe = Math.floor((now.getTime() + 3600_000) / 1000).toString(16);

    const result = buildShowcaseItemsFromCacheRows(
      [
        {
          client_id: "c2",
          client_name: "Mamba",
          stories: [
            {
              id: "s1",
              media_type: "STORY",
              media_url: `https://scontent.cdninstagram.com/v/story.jpg?oe=${futureOe}`,
              timestamp: "2026-12-24T14:50:00Z",
            },
          ],
          posts: [
            {
              id: "r1",
              media_type: "VIDEO",
              permalink: "https://www.instagram.com/reel/abc123/",
              media_url: `https://scontent.cdninstagram.com/v/reel.mp4?oe=${futureOe}`,
              thumbnail_url: `https://scontent.cdninstagram.com/v/reel-thumb.jpg?oe=${futureOe}`,
              timestamp: "2026-12-24T14:40:00Z",
            },
            {
              id: "p1",
              media_type: "IMAGE",
              media_url: `https://scontent.cdninstagram.com/v/feed.jpg?oe=${futureOe}`,
              timestamp: "2026-12-24T14:30:00Z",
            },
          ],
        },
      ],
      now,
    );

    expect(result.items.map((i) => i.kind)).toEqual(["story", "reel", "post"]);
    expect(result.items[1].posterUrl).toContain("/api/instagram-organic/media?url=");
  });
});
