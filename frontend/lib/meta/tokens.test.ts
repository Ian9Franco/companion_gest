import { describe, expect, it } from "vitest";
import { isMetaRateLimitError } from "./tokens";

describe("isMetaRateLimitError", () => {
  it.each([4, 17, 32, 613, 80000, 80001, 80002, 80003, 80004])(
    "detects Meta rate-limit code %i",
    (code) => {
      expect(isMetaRateLimitError(code)).toBe(true);
    },
  );

  it("detects HTTP 429", () => {
    expect(isMetaRateLimitError(undefined, undefined, 429)).toBe(true);
  });

  it("detects common rate-limit messages", () => {
    expect(isMetaRateLimitError(undefined, "User request limit reached")).toBe(true);
    expect(isMetaRateLimitError(undefined, "Too many calls to this ad-account")).toBe(true);
  });

  it("ignores unrelated errors", () => {
    expect(isMetaRateLimitError(100, "Invalid parameter")).toBe(false);
  });
});