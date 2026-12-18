import { describe, expect, it } from "vitest";
import { evaluateRateLimitUntil } from "./circuitBreaker";
import { greatestIsoTimestamp, batchCooldownRemainingMs } from "./metaSyncCooldown";

describe("evaluateRateLimitUntil", () => {
  it("reports inactive when null or in the past", () => {
    const now = Date.UTC(2026, 11, 18, 12, 0, 0);
    expect(evaluateRateLimitUntil(null, now).active).toBe(false);
    expect(evaluateRateLimitUntil(new Date(now - 1000).toISOString(), now).active).toBe(false);
  });

  it("reports active with remaining seconds when in the future", () => {
    const now = Date.UTC(2026, 11, 18, 12, 0, 0);
    const future = new Date(now + 185_000).toISOString();
    const state = evaluateRateLimitUntil(future, now);
    expect(state.active).toBe(true);
    expect(state.remainingSec).toBe(185);
    expect(state.message).toMatch(/4 min/);
  });
});

describe("greatestIsoTimestamp & batchCooldownRemainingMs", () => {
  it("uses greatest(last_batch_synced_at, last_attempt_at) so failed attempts also enforce cooldown", () => {
    const now = Date.UTC(2026, 11, 18, 12, 5, 0);
    const oldSuccess = new Date(now - 10 * 60 * 1000).toISOString();
    const recentFail = new Date(now - 60 * 1000).toISOString();

    expect(greatestIsoTimestamp(oldSuccess, recentFail)).toBe(recentFail);
    expect(batchCooldownRemainingMs("batch10", oldSuccess, now, recentFail)).toBe(4 * 60 * 1000);
  });
});
