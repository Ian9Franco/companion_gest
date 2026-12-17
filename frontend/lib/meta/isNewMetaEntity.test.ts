import { describe, expect, it } from "vitest";
import { isNewMetaEntity } from "@/lib/meta/isNewMetaEntity";

describe("isNewMetaEntity", () => {
  const now = new Date("2026-12-17T20:00:00.000Z");
  const days = 7;
  const msPerDay = 86_400_000;

  it("returns false for undefined, null, and empty", () => {
    expect(isNewMetaEntity(undefined, days, now)).toBe(false);
    expect(isNewMetaEntity(null, days, now)).toBe(false);
    expect(isNewMetaEntity("", days, now)).toBe(false);
    expect(isNewMetaEntity("   ", days, now)).toBe(false);
  });

  it("returns false for invalid date strings", () => {
    expect(isNewMetaEntity("not-a-date", days, now)).toBe(false);
  });

  it("returns false for future dates", () => {
    expect(isNewMetaEntity("2026-12-18T12:00:00Z", days, now)).toBe(false);
  });

  it("parses Meta offset without colon (-0300)", () => {
    expect(isNewMetaEntity("2026-12-15T15:57:10-0300", days, now)).toBe(true);
  });

  it("returns true when created 6 days ago", () => {
    const sixDaysAgo = new Date(now.getTime() - 6 * msPerDay);
    expect(isNewMetaEntity(sixDaysAgo.toISOString(), days, now)).toBe(true);
  });

  it("returns true on the exact 7-day boundary", () => {
    const exactlySevenDays = new Date(now.getTime() - 7 * msPerDay);
    expect(isNewMetaEntity(exactlySevenDays.toISOString(), days, now)).toBe(true);
  });

  it("returns false when created more than 7 days ago", () => {
    const eightDaysAgo = new Date(now.getTime() - 8 * msPerDay);
    expect(isNewMetaEntity(eightDaysAgo.toISOString(), days, now)).toBe(false);

    const justPastWindow = new Date(now.getTime() - 7 * msPerDay - 1);
    expect(isNewMetaEntity(justPastWindow.toISOString(), days, now)).toBe(false);
  });
});