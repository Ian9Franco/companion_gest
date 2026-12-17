import { describe, expect, it } from "vitest";
import { resolveIslandPrimaryMode, shouldShowMetaEqPeek } from "./islandPriority";

describe("resolveIslandPrimaryMode", () => {
  it("prioritizes meta sync over spotify and today", () => {
    expect(
      resolveIslandPrimaryMode({
        metaStatus: "running",
        spotifyEngaged: true,
        hasTodayTasks: true,
      }),
    ).toBe("meta-sync");
  });

  it("shows brief meta-done before spotify", () => {
    expect(
      resolveIslandPrimaryMode({
        metaStatus: "done",
        spotifyEngaged: true,
        hasTodayTasks: false,
      }),
    ).toBe("meta-done");
  });

  it("falls back to spotify then today", () => {
    expect(
      resolveIslandPrimaryMode({
        metaStatus: "idle",
        spotifyEngaged: true,
        hasTodayTasks: true,
      }),
    ).toBe("spotify");

    expect(
      resolveIslandPrimaryMode({
        metaStatus: "idle",
        spotifyEngaged: false,
        hasTodayTasks: true,
      }),
    ).toBe("today");
  });
});

describe("shouldShowMetaEqPeek", () => {
  it("is true only when sync runs with spotify engaged", () => {
    expect(
      shouldShowMetaEqPeek({
        metaStatus: "running",
        spotifyEngaged: true,
        hasTodayTasks: false,
      }),
    ).toBe(true);
    expect(
      shouldShowMetaEqPeek({
        metaStatus: "running",
        spotifyEngaged: false,
        hasTodayTasks: false,
      }),
    ).toBe(false);
  });
});