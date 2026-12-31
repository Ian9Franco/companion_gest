import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  getArgentinaTodayKey,
  resolvePostLoginFlavorDecision,
  type UserFlavorOption,
} from "./flavorPicker";

const FLAVOR_A: UserFlavorOption = {
  id: "flavor-a",
  name: "Agencia Alpha",
  tagline: "Uno",
  logo: "/a.png",
  color: "#111111",
};

const FLAVOR_B: UserFlavorOption = {
  id: "flavor-b",
  name: "Agencia Beta",
  tagline: "Dos",
  logo: "/b.png",
  color: "#222222",
};

describe("post-login flavor picker decision", () => {
  it("enters directly when user belongs to 1 flavor", () => {
    const decision = resolvePostLoginFlavorDecision({
      flavors: [FLAVOR_A],
      activeFlavorId: FLAVOR_A.id,
      rememberedFlavorId: null,
    });
    expect(decision).toEqual({
      needsPicker: false,
      preselectedFlavorId: FLAVOR_A.id,
    });
  });

  it("shows picker for 2+ flavors and preselects activeFlavorId", () => {
    const decision = resolvePostLoginFlavorDecision({
      flavors: [FLAVOR_A, FLAVOR_B],
      activeFlavorId: FLAVOR_B.id,
      rememberedFlavorId: null,
    });
    expect(decision).toEqual({
      needsPicker: true,
      preselectedFlavorId: FLAVOR_B.id,
    });
  });

  it("skips picker only when rememberedFlavorId matches an authorized flavor", () => {
    expect(
      resolvePostLoginFlavorDecision({
        flavors: [FLAVOR_A, FLAVOR_B],
        activeFlavorId: FLAVOR_A.id,
        rememberedFlavorId: FLAVOR_B.id,
      }),
    ).toEqual({
      needsPicker: false,
      preselectedFlavorId: FLAVOR_B.id,
    });

    // Un flavor ajeno recordado nunca se acepta.
    expect(
      resolvePostLoginFlavorDecision({
        flavors: [FLAVOR_A, FLAVOR_B],
        activeFlavorId: FLAVOR_A.id,
        rememberedFlavorId: "foreign-flavor",
      }),
    ).toEqual({
      needsPicker: true,
      preselectedFlavorId: FLAVOR_A.id,
    });
  });

  it("computes Argentina date key correctly across UTC midnight", () => {
    // 2026-12-31T01:30:00Z = 2026-12-30 22:30 en Buenos Aires (UTC-3).
    expect(getArgentinaTodayKey(new Date("2026-12-31T01:30:00Z"))).toBe("2026-12-30");
    // 2026-12-31T03:05:00Z = 2026-12-31 00:05 en Buenos Aires.
    expect(getArgentinaTodayKey(new Date("2026-12-31T03:05:00Z"))).toBe("2026-12-31");
  });
});

describe("pre-auth bundle isolation", () => {
  it("contains no hardcoded agency/flavor names in LoginGate or MissMinutesFlavorPicker", () => {
    const authDir = path.resolve(__dirname, "../../components/auth");
    const loginSrc = fs.readFileSync(path.join(authDir, "LoginGate.tsx"), "utf8");
    const pickerSrc = fs.readFileSync(
      path.join(authDir, "MissMinutesFlavorPicker.tsx"),
      "utf8",
    );
    const forbidden = [/palo\s*-?\s*alto/i, /\bfanger\b/i, /from\s+["']@\/lib\/flavors["']/];
    for (const pattern of forbidden) {
      expect(loginSrc).not.toMatch(pattern);
      expect(pickerSrc).not.toMatch(pattern);
    }
  });
});

describe("POST /api/auth/select-flavor", () => {
  it("returns 403 when user does not belong to requested flavor", async () => {
    vi.resetModules();
    vi.doMock("@/lib/supabase/server", () => ({
      createSupabaseServerClient: async () => ({
        auth: {
          getUser: async () => ({ data: { user: { id: "user-1" } } }),
        },
      }),
    }));
    vi.doMock("@/lib/supabase/admin", () => ({
      getSupabaseAdminClient: () => ({
        from: () => ({
          select: () => ({
            eq: () => ({
              eq: () => ({
                maybeSingle: async () => ({ data: null, error: null }),
              }),
            }),
          }),
        }),
      }),
    }));

    const { POST } = await import("@/app/api/auth/select-flavor/route");
    const req = new NextRequest("http://localhost:3000/api/auth/select-flavor", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ flavorId: "flavor-ajeno" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(403);
    vi.doUnmock("@/lib/supabase/server");
    vi.doUnmock("@/lib/supabase/admin");
  });
});
