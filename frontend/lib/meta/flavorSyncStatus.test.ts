import { describe, expect, it } from "vitest";
import { batchCooldownRemainingMs } from "./metaSyncCooldown";
import { isMetaSyncLockStale, META_SYNC_STALE_LOCK_MS } from "./flavorSyncStatusTypes";

describe("isMetaSyncLockStale", () => {
  const now = Date.parse("2026-12-17T18:00:00.000Z");

  it("idle is never stale", () => {
    expect(
      isMetaSyncLockStale(
        { status: "idle", updated_at: "2020-01-01T00:00:00.000Z" },
        now,
      ),
    ).toBe(false);
  });

  it("running within window is fresh", () => {
    const updated = new Date(now - META_SYNC_STALE_LOCK_MS + 1000).toISOString();
    expect(isMetaSyncLockStale({ status: "running", updated_at: updated }, now)).toBe(false);
  });

  it("running older than window is stale", () => {
    const updated = new Date(now - META_SYNC_STALE_LOCK_MS - 1).toISOString();
    expect(isMetaSyncLockStale({ status: "running", updated_at: updated }, now)).toBe(true);
  });
});

describe("batchCooldownRemainingMs (lock guardrails)", () => {
  const now = Date.parse("2026-12-17T12:00:00.000Z");

  it("blocks rapid todas re-runs", () => {
    const last = new Date(now - 60_000).toISOString();
    expect(batchCooldownRemainingMs("all", last, now)).toBeGreaterThan(0);
  });
});