import { describe, expect, it } from "vitest";
import {
  extractMetaCreativeVideoId,
  isMetaVideoFormatHint,
} from "./adPreviewMedia";

describe("extractMetaCreativeVideoId", () => {
  it("reads video_id from object_story_spec.video_data", () => {
    expect(
      extractMetaCreativeVideoId({
        object_story_spec: { video_data: { video_id: "120249311285030027" } },
      }),
    ).toBe("120249311285030027");
  });

  it("reads from asset_feed_spec.videos", () => {
    expect(
      extractMetaCreativeVideoId({
        asset_feed_spec: {
          videos: [{ video_id: "998877" }],
        },
      }),
    ).toBe("998877");
  });

  it("parses stringified asset_feed_spec", () => {
    expect(
      extractMetaCreativeVideoId({
        asset_feed_spec: JSON.stringify({ videos: [{ video_id: "445566" }] }),
      }),
    ).toBe("445566");
  });

  it("reads video_id from carousel child_attachments", () => {
    expect(
      extractMetaCreativeVideoId({
        object_story_spec: {
          link_data: {
            child_attachments: [{ video_id: "112233" }],
          },
        },
      }),
    ).toBe("112233");
  });
});

describe("isMetaVideoFormatHint", () => {
  it("matches Video format and VIDEO media type", () => {
    expect(isMetaVideoFormatHint("Video")).toBe(true);
    expect(isMetaVideoFormatHint(undefined, "VIDEO")).toBe(true);
    expect(isMetaVideoFormatHint("Imagen")).toBe(false);
  });
});