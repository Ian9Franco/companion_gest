import { describe, expect, it } from "vitest";
import {
  listIslandActivities,
  primaryIslandActivity,
  secondaryIslandActivity,
} from "./islandActivities";
import { resolveIslandPrimaryMode } from "./islandPriority";

describe("resolveIslandPrimaryMode", () => {
  it("keeps Meta progress, completion, and errors in the main island", () => {
    expect(resolveIslandPrimaryMode("running")).toBe("meta-sync");
    expect(resolveIslandPrimaryMode("done")).toBe("meta-done");
    expect(resolveIslandPrimaryMode("error")).toBe("meta-done");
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

  it("prioritizes meta running over notification, next-task, spotify, and today", () => {
    const list = listIslandActivities({
      ...base,
      metaStatus: "running",
      unreadNotifications: 3,
      hasImminentTask: true,
      spotifyEngaged: true,
    });
    expect(list.map((a) => a.kind)).toEqual([
      "meta-sync",
      "notification",
      "next-task",
      "spotify",
    ]);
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

  it("falls back to notification after meta-done expires", () => {
    const t0 = 1_000_000;
    const list = listIslandActivities(
      {
        ...base,
        metaStatus: "done",
        metaDoneExpiresAtMs: t0 + 3_000,
        unreadNotifications: 1,
        spotifyEngaged: true,
      },
      t0 + 4_000,
    );
    expect(list.map((a) => a.kind)).toEqual(["notification", "spotify"]);
  });

  it("orders notification below meta-done but above next-task and spotify", () => {
    const t0 = 500_000;
    const list = listIslandActivities(
      {
        ...base,
        metaStatus: "done",
        unreadNotifications: 2,
        hasImminentTask: true,
        spotifyEngaged: true,
      },
      t0,
    );
    const kinds = list.map((a) => a.kind);
    expect(kinds.indexOf("meta-done")).toBeLessThan(kinds.indexOf("notification"));
    expect(kinds.indexOf("notification")).toBeLessThan(kinds.indexOf("next-task"));
    expect(kinds.indexOf("next-task")).toBeLessThan(kinds.indexOf("spotify"));
  });

  it("returns null secondaryIslandActivity when only today is present", () => {
    expect(secondaryIslandActivity(base)).toBeNull();
  });

  it("exposes spotify as secondary when meta-sync is primary", () => {
    expect(
      secondaryIslandActivity({
        ...base,
        metaStatus: "running",
        spotifyEngaged: true,
      })?.kind,
    ).toBe("spotify");
  });

  it("ignores meta activities when hasMetaSync is false", () => {
    const list = listIslandActivities({
      metaStatus: "running",
      hasMetaSync: false,
      hasImminentTask: true,
    });
    expect(list[0]?.kind).toBe("next-task");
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
