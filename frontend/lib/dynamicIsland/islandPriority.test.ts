import { describe, expect, it } from "vitest";
import { listIslandActivities, primaryIslandActivity } from "./islandActivities";
import { resolveIslandPrimaryMode } from "./islandPriority";

describe("resolveIslandPrimaryMode", () => {
  it("keeps Meta progress and completion in the main island", () => {
    expect(resolveIslandPrimaryMode("running")).toBe("meta-sync");
    expect(resolveIslandPrimaryMode("done")).toBe("meta-done");
  });

  it("shows the agenda when Meta has no progress to show", () => {
    expect(resolveIslandPrimaryMode("idle")).toBe("today");
  });
});

describe("listIslandActivities", () => {
  const base = {
    metaStatus: "idle" as const,
    hasMetaSync: true,
  };

  it("prioritizes meta running over spotify and today", () => {
    const list = listIslandActivities({
      ...base,
      metaStatus: "running",
      spotifyEngaged: true,
    });
    expect(list[0]?.kind).toBe("meta-sync");
  });

  it("drops expired meta-done and falls back to today", () => {
    const t0 = 1_000_000;
    const list = listIslandActivities(
      { ...base, metaStatus: "done", metaDoneExpiresAtMs: t0 + 3_000 },
      t0 + 5_000,
    );
    expect(list.some((a) => a.kind === "meta-done")).toBe(false);
    expect(list[0]?.kind).toBe("today");
  });

  it("orders notification below meta-done but above spotify", () => {
    const t0 = 500_000;
    const list = listIslandActivities(
      {
        ...base,
        metaStatus: "done",
        unreadNotifications: 2,
        spotifyEngaged: true,
      },
      t0,
    );
    const kinds = list.map((a) => a.kind);
    expect(kinds.indexOf("meta-done")).toBeLessThan(kinds.indexOf("notification"));
    expect(kinds.indexOf("notification")).toBeLessThan(kinds.indexOf("spotify"));
  });

  it("primaryIslandActivity stays compatible with resolveIslandPrimaryMode for meta", () => {
    expect(
      primaryIslandActivity({
        metaStatus: "running",
        hasMetaSync: true,
      }).kind,
    ).toBe("meta-sync");
    expect(resolveIslandPrimaryMode("running")).toBe("meta-sync");
  });
});