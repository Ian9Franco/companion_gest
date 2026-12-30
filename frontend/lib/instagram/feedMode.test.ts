import { describe, expect, it } from "vitest";
import {
  fetchLimitForFeedMode,
  isInstagramReel,
  normalizeInstagramFeedMode,
  selectFeedAndReels,
} from "./feedMode";

describe("instagram feedMode helpers", () => {
  const sample = [
    { id: "1", media_type: "IMAGE", permalink: "https://instagram.com/p/1" },
    { id: "2", media_type: "IMAGE", permalink: "https://instagram.com/p/2" },
    { id: "3", media_type: "CAROUSEL_ALBUM", permalink: "https://instagram.com/p/3" },
    { id: "4", media_type: "IMAGE", permalink: "https://instagram.com/p/4" },
    { id: "5", media_type: "IMAGE", permalink: "https://instagram.com/p/5" },
    { id: "6", media_type: "VIDEO", permalink: "https://instagram.com/reel/6" },
    { id: "7", media_type: "IMAGE", permalink: "https://instagram.com/p/7" },
    { id: "8", media_type: "REEL", permalink: "https://instagram.com/reel/8" },
  ];

  it("normalizes unknown modes to feed", () => {
    expect(normalizeInstagramFeedMode("reels")).toBe("reels");
    expect(normalizeInstagramFeedMode("both")).toBe("both");
    expect(normalizeInstagramFeedMode("other")).toBe("feed");
    expect(normalizeInstagramFeedMode(null)).toBe("feed");
  });

  it("detects reels by type, productType, or permalink", () => {
    expect(isInstagramReel({ media_type: "REEL" })).toBe(true);
    expect(isInstagramReel({ media_type: "VIDEO" })).toBe(true);
    expect(isInstagramReel({ productType: "clips" })).toBe(true);
    expect(isInstagramReel({ permalink: "https://instagram.com/reel/abc/" })).toBe(true);
    expect(isInstagramReel({ media_type: "IMAGE", permalink: "https://instagram.com/p/abc/" })).toBe(false);
  });

  it("selects latest 5 feed, latest 5 reels, or both deduplicated", () => {
    expect(selectFeedAndReels(sample, "feed", 5).map((p) => p.id)).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
    ]);
    expect(selectFeedAndReels(sample, "reels", 5).map((p) => p.id)).toEqual(["6", "8"]);
    expect(selectFeedAndReels(sample, "both", 5).map((p) => p.id)).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "8",
    ]);
  });

  it("fetches deeper when searching for reels past flyers", () => {
    expect(fetchLimitForFeedMode("feed", 5)).toBe(5);
    expect(fetchLimitForFeedMode("reels", 5)).toBeGreaterThanOrEqual(18);
    expect(fetchLimitForFeedMode("both", 5)).toBeGreaterThanOrEqual(18);
  });
});
