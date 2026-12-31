import { describe, expect, it } from "vitest";
import {
  ALL_MCP_SCOPES,
  extractBearerToken,
  generateAgentToken,
  hashAgentToken,
  hasMcpScope,
  sanitizeScopes,
} from "./agentKeys";

describe("MCP agentKeys", () => {
  it("generates prefixed tokens and deterministic SHA-256 hashes", () => {
    const first = generateAgentToken();
    const second = generateAgentToken();

    expect(first.rawToken.startsWith("cgm_")).toBe(true);
    expect(first.tokenPrefix.startsWith("cgm_")).toBe(true);
    expect(first.tokenHash).toBe(hashAgentToken(first.rawToken));
    expect(first.tokenHash).not.toBe(second.tokenHash);
    expect(first.tokenHash).toHaveLength(64);
  });

  it("extracts bearer token only when formatted with cgm_ prefix", () => {
    expect(extractBearerToken("Bearer cgm_abc123")).toBe("cgm_abc123");
    expect(extractBearerToken("bearer cgm_xyz")).toBe("cgm_xyz");
    expect(extractBearerToken("Bearer other_123")).toBeNull();
    expect(extractBearerToken("Basic cgm_123")).toBeNull();
    expect(extractBearerToken(null)).toBeNull();
  });

  it("sanitizes scopes and enforces scope checks", () => {
    expect(sanitizeScopes([])).toEqual([...ALL_MCP_SCOPES]);
    expect(sanitizeScopes(["clients:read", "bogus:scope", "clients:read"])).toEqual([
      "clients:read",
    ]);
    expect(
      hasMcpScope(
        {
          keyId: "1",
          userId: "u1",
          ownerName: "Ian",
          flavorId: "fanger",
          agentLabel: "Cursor",
          scopes: ["clients:read"],
          isFlavorAdmin: false,
          authorBadge: "Ian · Agente (Cursor)",
        },
        "clients:write",
      ),
    ).toBe(false);
  });
});
