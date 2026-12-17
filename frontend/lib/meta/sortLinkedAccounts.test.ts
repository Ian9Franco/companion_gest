import { describe, expect, it } from "vitest";
import { sortLinkedAccountsBySyncPriority } from "./sortLinkedAccounts";

describe("sortLinkedAccountsBySyncPriority", () => {
  it("orders null last_synced first, then oldest timestamps", () => {
    const input = [
      { id: "c", lastSyncedAt: "2025-01-10T00:00:00.000Z" },
      { id: "a", lastSyncedAt: null },
      { id: "b", lastSyncedAt: "2025-01-01T00:00:00.000Z" },
      { id: "d", lastSyncedAt: "2025-01-05T00:00:00.000Z" },
    ];
    expect(sortLinkedAccountsBySyncPriority(input).map((r) => r.id)).toEqual([
      "a",
      "b",
      "d",
      "c",
    ]);
  });
});