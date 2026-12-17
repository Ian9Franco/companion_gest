import { describe, expect, it } from "vitest";
import { memberBubbleTintColor } from "./chatBubbleMemberTint";

describe("memberBubbleTintColor", () => {
  it("accepts 6-digit hex colors", () => {
    expect(memberBubbleTintColor("#FAD4C0")).toBe("#FAD4C0");
    expect(memberBubbleTintColor("  #C3D7F7  ")).toBe("#C3D7F7");
  });

  it("rejects invalid values", () => {
    expect(memberBubbleTintColor(undefined)).toBeNull();
    expect(memberBubbleTintColor("")).toBeNull();
    expect(memberBubbleTintColor("#abc")).toBeNull();
    expect(memberBubbleTintColor("rose")).toBeNull();
  });
});