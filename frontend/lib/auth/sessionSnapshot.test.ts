import { describe, expect, it } from "vitest";
import {
  AUTH_SESSION_SNAPSHOT_MAX_AGE_MS,
  buildAuthSessionSnapshot,
  parseAuthSessionSnapshot,
} from "./sessionSnapshot";

const NOW = 1_800_000_000_000;

function validSnapshot(overrides: Record<string, unknown> = {}) {
  return {
    v: 1,
    userId: "user-1",
    flavorId: "flavor-a",
    allowedFlavorIds: ["flavor-a", "flavor-b"],
    member: {
      id: "user-1",
      name: "Companion",
      email: "companion@example.com",
      role: "Admin",
      icon: "sparkles",
      color: "#F6C8E4",
    },
    savedAt: NOW,
    ...overrides,
  };
}

describe("auth session snapshot", () => {
  it("acepta un snapshot de UI sin tokens", () => {
    const parsed = parseAuthSessionSnapshot(validSnapshot(), NOW);
    expect(parsed?.userId).toBe("user-1");
    expect(parsed?.flavorId).toBe("flavor-a");
    expect(parsed?.allowedFlavorIds).toEqual(["flavor-a", "flavor-b"]);
    expect(JSON.stringify(parsed)).not.toMatch(/token|password|refresh/i);
  });

  it("rechaza flavor fuera de membresías, usuario distinto o snapshot vencido", () => {
    expect(
      parseAuthSessionSnapshot(
        validSnapshot({ flavorId: "flavor-ajeno" }),
        NOW,
      ),
    ).toBeNull();
    expect(
      parseAuthSessionSnapshot(
        validSnapshot({
          member: { ...validSnapshot().member, id: "otro-user" },
        }),
        NOW,
      ),
    ).toBeNull();
    expect(
      parseAuthSessionSnapshot(
        validSnapshot({ savedAt: NOW - AUTH_SESSION_SNAPSHOT_MAX_AGE_MS - 1 }),
        NOW,
      ),
    ).toBeNull();
  });

  it("parsea cookie URI-encoded", () => {
    const encoded = encodeURIComponent(JSON.stringify(validSnapshot()));
    expect(parseAuthSessionSnapshot(encoded, NOW)?.userId).toBe("user-1");
  });

  it("no arma snapshot si el flavor activo no está autorizado", () => {
    expect(
      buildAuthSessionSnapshot({
        userId: "user-1",
        flavorId: "flavor-a",
        allowedFlavorIds: ["flavor-b"],
        now: NOW,
      }),
    ).toBeNull();
  });
});
