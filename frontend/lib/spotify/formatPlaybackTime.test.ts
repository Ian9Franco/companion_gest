import { describe, expect, it } from "vitest";
import { formatPlaybackTime } from "./formatPlaybackTime";

describe("formatPlaybackTime", () => {
  it("formats minutes and zero-padded seconds", () => {
    expect(formatPlaybackTime(0)).toBe("0:00");
    expect(formatPlaybackTime(108_000)).toBe("1:48");
    expect(formatPlaybackTime(134_000)).toBe("2:14");
  });

  it("never returns negative segments", () => {
    expect(formatPlaybackTime(-500)).toBe("0:00");
  });
});