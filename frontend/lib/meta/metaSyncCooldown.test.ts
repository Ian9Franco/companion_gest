import { describe, expect, it } from "vitest";
import {
  batchCooldownRemainingMs,
  isSyncedTodayAr,
  META_ALL_BATCH_COOLDOWN_MS,
  META_BATCH10_COOLDOWN_MS,
  META_CLIENT_COOLDOWN_MS,
  msUntilCooldownEnds,
} from "./metaSyncCooldown";

describe("msUntilCooldownEnds", () => {
  const now = Date.parse("2026-12-17T12:00:00.000Z");

  it("returns 0 when never synced", () => {
    expect(msUntilCooldownEnds(null, META_CLIENT_COOLDOWN_MS, now)).toBe(0);
  });

  it("returns remaining client cooldown", () => {
    const last = new Date(now - 30_000).toISOString();
    expect(msUntilCooldownEnds(last, META_CLIENT_COOLDOWN_MS, now)).toBe(60_000);
  });
});

describe("batchCooldownRemainingMs", () => {
  const now = Date.parse("2026-12-17T12:00:00.000Z");

  it("enforces 5 minute batch10 gap", () => {
    const last = new Date(now - META_BATCH10_COOLDOWN_MS + 5_000).toISOString();
    expect(batchCooldownRemainingMs("batch10", last, now)).toBe(5_000);
  });

  it("enforces 20 minute todas gap", () => {
    const last = new Date(now - META_ALL_BATCH_COOLDOWN_MS + 1_000).toISOString();
    expect(batchCooldownRemainingMs("all", last, now)).toBe(1_000);
  });
});

describe("isSyncedTodayAr", () => {
  it("returns false when never synced or invalid", () => {
    expect(isSyncedTodayAr(null)).toBe(false);
    expect(isSyncedTodayAr("not-a-date")).toBe(false);
  });

  it("compares calendar day in America/Argentina/Buenos_Aires", () => {
    // 2026-12-29 14:00 ART = 17:00 UTC
    const now = Date.parse("2026-12-29T17:00:00.000Z");
    // Same AR day (00:30 ART = 03:30 UTC)
    expect(isSyncedTodayAr("2026-12-29T03:30:00.000Z", now)).toBe(true);
    // Previous AR day (23:30 ART on Dec 28 = 02:30 UTC on Dec 29)
    expect(isSyncedTodayAr("2026-12-29T02:30:00.000Z", now)).toBe(false);
  });
});