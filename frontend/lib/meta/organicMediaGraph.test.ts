import { describe, expect, it } from "vitest";
import { normalizeInstagramUsername } from "@/lib/meta/organicMediaGraph";

describe("normalizeInstagramUsername", () => {
  it("strips @ and profile URL", () => {
    expect(normalizeInstagramUsername("@ian.franco._")).toBe("ian.franco._");
    expect(
      normalizeInstagramUsername("https://www.instagram.com/ian.franco._/"),
    ).toBe("ian.franco._");
  });
});