import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FLAVORS } from "@/lib/flavors";
import {
  filterPendingRowsByManagedFlavors,
  getManagedFlavorOptions,
  resolveDecisionTargetFlavor,
} from "@/lib/signupApproval/authorization";

const state = {
  callerId: "admin-user-id",
  callerFlavors: [] as string[],
  targetProfile: {
    id: "target-user-id",
    email: "nuevo@example.com",
    display_name: "Usuario Nuevo",
    approval_status: "pending",
    flavor_id: null as string | null,
  },
  userRpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
  adminRpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
  emailCalls: [] as Array<Record<string, unknown>>,
};

const mockUserClient = {
  auth: {
    getUser: vi.fn(async () => ({
      data: { user: state.callerId ? { id: state.callerId } : null },
      error: state.callerId ? null : new Error("unauthorized"),
    })),
  },
  rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => {
    state.userRpcCalls.push({ fn, args });
    if (fn === "is_flavor_admin") {
      const flavor = String(args.p_flavor ?? "");
      return { data: state.callerFlavors.includes(flavor), error: null };
    }
    return { data: null, error: new Error(`Unexpected user rpc: ${fn}`) };
  }),
};

const mockAdminClient = {
  from: vi.fn((table: string) => {
    if (table === "profiles") {
      return {
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: state.targetProfile, error: null }),
          }),
        }),
      };
    }
    if (table === "signup_approval_tokens") {
      return {
        select: () => ({
          eq: () => ({
            is: () => ({
              is: () => ({
                gt: () => ({
                  order: () => ({
                    limit: () => ({
                      maybeSingle: async () => ({
                        data: { token: "tok_existing_123" },
                        error: null,
                      }),
                    }),
                  }),
                }),
              }),
            }),
          }),
        }),
      };
    }
    throw new Error(`Unexpected admin table: ${table}`);
  }),
  rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => {
    state.adminRpcCalls.push({ fn, args });
    if (fn === "apply_signup_approval_decision") {
      return {
        data: {
          ok: true,
          decision: args.p_decision,
          target_flavor_id: args.p_target_flavor,
        },
        error: null,
      };
    }
    return { data: null, error: new Error(`Unexpected admin rpc: ${fn}`) };
  }),
};

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => mockUserClient),
}));

vi.mock("@/lib/supabase/config", () => ({
  ENV_CONFIG: {
    supabaseUrl: "https://example.supabase.co",
    supabaseAnonKey: "anon-key",
  },
  isSupabaseConfigured: () => true,
}));

vi.mock("@/lib/supabase/admin", () => ({
  getSupabaseAdminClient: () => mockAdminClient,
}));

vi.mock("@/lib/signupApproval/email", () => ({
  sendApplicantDecisionEmail: vi.fn(async (payload: Record<string, unknown>) => {
    state.emailCalls.push(payload);
  }),
}));

import { POST as adminDecidePost } from "@/app/api/signup-approval/admin-decide/route";

function makeRequest(body: Record<string, unknown>, jwt = "valid-jwt") {
  return new NextRequest("http://localhost:3000/api/signup-approval/admin-decide", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${jwt}`,
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  state.callerId = "admin-user-id";
  state.callerFlavors = [];
  state.targetProfile = {
    id: "target-user-id",
    email: "nuevo@example.com",
    display_name: "Usuario Nuevo",
    approval_status: "pending",
    flavor_id: null,
  };
  state.userRpcCalls = [];
  state.adminRpcCalls = [];
  state.emailCalls = [];
  vi.clearAllMocks();
});

describe("POST /api/signup-approval/admin-decide flavor authorization", () => {
  it("returns 403 when a palo-alto admin tries to approve in fanger", async () => {
    state.callerFlavors = ["palo-alto"];

    const res = await adminDecidePost(
      makeRequest({
        userId: "target-user-id",
        decision: "approved",
        targetFlavorId: "fanger",
      }),
    );

    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ ok: false });
    expect(state.userRpcCalls).toEqual([
      { fn: "is_flavor_admin", args: { p_flavor: "fanger" } },
    ]);
    expect(state.adminRpcCalls).toHaveLength(0);
    expect(state.emailCalls).toHaveLength(0);
  });

  it("returns 403 when a palo-alto admin tries to reject in fanger", async () => {
    state.callerFlavors = ["palo-alto"];

    const res = await adminDecidePost(
      makeRequest({
        userId: "target-user-id",
        decision: "rejected",
        targetFlavorId: "fanger",
      }),
    );

    expect(res.status).toBe(403);
    expect(state.userRpcCalls).toEqual([
      { fn: "is_flavor_admin", args: { p_flavor: "fanger" } },
    ]);
    expect(state.adminRpcCalls).toHaveLength(0);
  });

  it("returns 403 when a palo-alto admin tries to approve a fanger-assigned signup in palo-alto", async () => {
    state.callerFlavors = ["palo-alto"];
    state.targetProfile.flavor_id = "fanger";

    const res = await adminDecidePost(
      makeRequest({
        userId: "target-user-id",
        decision: "approved",
        targetFlavorId: "palo-alto",
      }),
    );

    expect(res.status).toBe(403);
    expect(state.adminRpcCalls).toHaveLength(0);
  });

  it("allows a fanger admin to approve in fanger", async () => {
    state.callerFlavors = ["fanger"];

    const res = await adminDecidePost(
      makeRequest({
        userId: "target-user-id",
        decision: "approved",
        targetFlavorId: "fanger",
      }),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      decision: "approved",
      targetFlavorId: "fanger",
    });
    expect(state.userRpcCalls).toEqual([
      { fn: "is_flavor_admin", args: { p_flavor: "fanger" } },
    ]);
    expect(state.adminRpcCalls).toEqual([
      {
        fn: "apply_signup_approval_decision",
        args: {
          p_token: "tok_existing_123",
          p_decision: "approved",
          p_target_flavor: "fanger",
        },
      },
    ]);
    expect(state.emailCalls).toHaveLength(1);
  });

  it("allows a fanger admin to reject in fanger without assigning a flavor", async () => {
    state.callerFlavors = ["fanger"];

    const res = await adminDecidePost(
      makeRequest({
        userId: "target-user-id",
        decision: "rejected",
        targetFlavorId: "fanger",
      }),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ok: true,
      decision: "rejected",
      targetFlavorId: null,
    });
    expect(state.userRpcCalls).toEqual([
      { fn: "is_flavor_admin", args: { p_flavor: "fanger" } },
    ]);
    expect(state.adminRpcCalls).toEqual([
      {
        fn: "apply_signup_approval_decision",
        args: {
          p_token: "tok_existing_123",
          p_decision: "rejected",
          p_target_flavor: null,
        },
      },
    ]);
  });

  it("fails closed with 403 when rejecting a flavorless signup without a target flavor", async () => {
    state.callerFlavors = ["fanger"];

    const res = await adminDecidePost(
      makeRequest({
        userId: "target-user-id",
        decision: "rejected",
        targetFlavorId: null,
      }),
    );

    expect(res.status).toBe(403);
    expect(state.adminRpcCalls).toHaveLength(0);
  });
});

describe("approvals panel flavor filtering", () => {
  const sampleRows = [
    { key: "s-null", kind: "signup" as const, flavor_id: null },
    { key: "s-fanger", kind: "signup" as const, flavor_id: "fanger" },
    { key: "s-pa", kind: "signup" as const, flavor_id: "palo-alto" },
    { key: "f-fanger", kind: "flavor_access" as const, flavor_id: "fanger" },
    { key: "f-pa", kind: "flavor_access" as const, flavor_id: "palo-alto" },
    { key: "c-fanger", kind: "client_access" as const, flavor_id: "fanger" },
    { key: "c-pa", kind: "client_access" as const, flavor_id: "palo-alto" },
  ];

  it("shows only managed flavors plus flavorless signups for a fanger admin", () => {
    const filtered = filterPendingRowsByManagedFlavors(sampleRows, ["fanger"]);
    expect(filtered.map((r) => r.key)).toEqual([
      "s-null",
      "s-fanger",
      "f-fanger",
      "c-fanger",
    ]);
  });

  it("hides all rows when the user administers no flavors", () => {
    expect(filterPendingRowsByManagedFlavors(sampleRows, [])).toEqual([]);
  });

  it("returns only managed flavor options for the assignment selector", () => {
    const options = getManagedFlavorOptions(["fanger"], FLAVORS);
    expect(options.map((f) => f.id)).toEqual(["fanger"]);
  });

  it("validates resolveDecisionTargetFlavor edge cases", () => {
    expect(
      resolveDecisionTargetFlavor({
        decision: "approved",
        requestedFlavorId: "inexistente",
        profileFlavorId: null,
      }),
    ).toMatchObject({ ok: false, status: 400 });
  });
});
