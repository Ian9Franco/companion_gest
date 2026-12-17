import { describe, expect, it } from "vitest";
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
