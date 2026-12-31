import { describe, expect, it } from "vitest";
import {
  authenticateMcpToken,
  computeExpiryIso,
  hashAgentToken,
  isTokenExpired,
  normalizeExpiryDays,
} from "./agentKeys";
import { requiresHumanApproval, summarizeCriticalAction } from "./humanApproval";
import { UNTRUSTED_CONTENT_TOOLS, wrapUntrustedToolData } from "./untrustedData";

describe("MCP token expiration & auto-revocation", () => {
  it("normalizes expiry days to 7, 30 or 90", () => {
    expect(normalizeExpiryDays(7)).toBe(7);
    expect(normalizeExpiryDays(90)).toBe(90);
    expect(normalizeExpiryDays(365)).toBe(30);
    expect(normalizeExpiryDays(undefined)).toBe(30);
    const future = computeExpiryIso(7, Date.parse("2026-12-31T00:00:00Z"));
    expect(future).toBe("2027-01-07T00:00:00.000Z");
    expect(isTokenExpired("2026-12-30T00:00:00Z", Date.parse("2026-12-31T00:00:00Z"))).toBe(true);
    expect(isTokenExpired("2027-01-02T00:00:00Z", Date.parse("2026-12-31T00:00:00Z"))).toBe(false);
  });

  it("auto-revokes expired tokens on authentication and returns null (401)", async () => {
    const rawToken = "cgm_expired_test_token";
    const captured: { payload: Record<string, unknown> | null } = { payload: null };
    const db = {
      from: (table: string) => {
        if (table === "agent_api_keys") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: "k-exp",
                    user_id: "u-1",
                    owner_name: "Ian",
                    flavor_id: "palo-alto",
                    agent_label: "Cursor",
                    token_hash: hashAgentToken(rawToken),
                    scopes: ["clients:read"],
                    enabled: true,
                    revoked_at: null,
                    expires_at: "2020-01-01T00:00:00.000Z",
                  },
                  error: null,
                }),
              }),
            }),
            update: (payload: Record<string, unknown>) => {
              captured.payload = payload;
              return { eq: async () => ({ data: null, error: null }) };
            },
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    };

    const ctx = await authenticateMcpToken(db as never, rawToken);
    expect(ctx).toBeNull();
    expect(captured.payload).toMatchObject({ enabled: false });
    expect(typeof captured.payload?.revoked_at).toBe("string");
  });

  it("awaits the lazy update builder so last_used_at actually executes", async () => {
    const rawToken = "cgm_valid_usage_token";
    let executed = false;
    let updatedPayload: Record<string, unknown> | null = null;
    const db = {
      from: (table: string) => {
        if (table === "agent_api_keys") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: "k-ok",
                    user_id: "u-1",
                    owner_name: "Ian",
                    flavor_id: "fanger",
                    agent_label: "Antigravity",
                    token_hash: hashAgentToken(rawToken),
                    scopes: ["clients:read"],
                    enabled: true,
                    revoked_at: null,
                    expires_at: "2099-01-01T00:00:00.000Z",
                  },
                  error: null,
                }),
              }),
            }),
            update: (payload: Record<string, unknown>) => ({
              eq: () => ({
                then: (resolve: (val: { data: null; error: null }) => unknown) => {
                  executed = true;
                  updatedPayload = payload;
                  return Promise.resolve({ data: null, error: null }).then(resolve);
                },
              }),
            }),
          };
        }
        if (table === "user_flavors") {
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: async () => ({ data: { role: "admin" }, error: null }),
                }),
              }),
            }),
          };
        }
        if (table === "profiles") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: { approval_status: "approved" }, error: null }),
              }),
            }),
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    };

    const ctx = await authenticateMcpToken(db as never, rawToken);
    expect(ctx?.keyId).toBe("k-ok");
    expect(executed).toBe(true);
    expect(typeof (updatedPayload as Record<string, unknown> | null)?.last_used_at).toBe("string");
  });
});

describe("MCP Human-in-the-Loop critical action detection", () => {
  it("requires human approval for delete_resource, create_client, archive and memberIds changes", () => {
    expect(requiresHumanApproval("delete_resource", { resourceId: "r1" })).toBe(true);
    expect(requiresHumanApproval("create_client", { name: "Acme" })).toBe(true);
    expect(requiresHumanApproval("update_client", { clientId: "c1", archived: true })).toBe(true);
    expect(requiresHumanApproval("update_client", { clientId: "c1", memberIds: ["u1"] })).toBe(true);
    expect(requiresHumanApproval("update_client", { clientId: "c1", name: "Nuevo nombre" })).toBe(false);
    expect(requiresHumanApproval("list_clients", {})).toBe(false);
    expect(summarizeCriticalAction("create_client", { name: "Acme" })).toContain("Acme");
  });
});

describe("MCP untrusted content labeling (Indirect Prompt Injection defense)", () => {
  it("tags third-party tool outputs with _security.untrustedContent=true", () => {
    const wrapped = wrapUntrustedToolData("get_client_competitors_feed", {
      competitors: [{ username: "rival" }],
    });
    expect(wrapped._security.untrustedContent).toBe(true);
    expect(wrapped._security.source).toBe("get_client_competitors_feed");
    expect(wrapped._security.notice).toMatch(/DATOS/i);
    expect(UNTRUSTED_CONTENT_TOOLS.has("get_client_instagram_organic")).toBe(true);
    expect(UNTRUSTED_CONTENT_TOOLS.has("read_team_chats")).toBe(true);
    expect(UNTRUSTED_CONTENT_TOOLS.has("estimate_client_ecommerce_ticket")).toBe(true);
  });
});
