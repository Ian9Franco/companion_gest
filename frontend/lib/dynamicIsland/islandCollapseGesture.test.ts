import { describe, expect, it } from "vitest";
import {
  shouldCollapseIslandByDrag,
  ISLAND_COLLAPSE_DRAG_PX,
  ISLAND_COLLAPSE_UPWARD_VELOCITY,
} from "./islandCollapseGesture";

describe("shouldCollapseIslandByDrag", () => {
  it("collapses when dragged up past threshold", () => {
    expect(shouldCollapseIslandByDrag(-ISLAND_COLLAPSE_DRAG_PX - 1, 0)).toBe(true);
  });

  it("collapses on upward flick velocity", () => {
    expect(
      shouldCollapseIslandByDrag(0, -ISLAND_COLLAPSE_UPWARD_VELOCITY - 10)
    ).toBe(true);
  });

  it("snaps back on small upward drag", () => {
    expect(shouldCollapseIslandByDrag(-20, 0)).toBe(false);
  });

  it("ignores downward drag (old inverted gesture)", () => {
    expect(shouldCollapseIslandByDrag(80, 500)).toBe(false);
  });
});