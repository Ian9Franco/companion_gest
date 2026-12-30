import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import { listConfiguredFlavors } from "@/lib/flavors";
import { adminSignupEmailHtml } from "@/lib/signupApproval/html";
import {
  SIGNUP_TOKEN_TTL_DAYS,
  SIGNUP_TOKEN_TTL_MS,
  buildTokenExpiryIso,
  validateSignupDecisionInput,
  type SignupTokenRow,
} from "@/lib/signupApproval/validation";

const NOW_MS = Date.parse("2026-12-30T15:00:00.000Z");

function makeTokenRow(overrides: Partial<SignupTokenRow> = {}): SignupTokenRow {
  return {
    token: "tok_abc123",
    user_id: "00000000-0000-0000-0000-000000000001",
    used_at: null,
    expires_at: buildTokenExpiryIso(NOW_MS),
    target_flavor_id: null,
    ...overrides,
  };
}

describe("signup approval token validation", () => {
  it("generates a 7-day expiry timestamp", () => {
    expect(SIGNUP_TOKEN_TTL_DAYS).toBe(7);
    const iso = buildTokenExpiryIso(NOW_MS);
    expect(Date.parse(iso) - NOW_MS).toBe(SIGNUP_TOKEN_TTL_MS);
  });

  it("rejects missing token", () => {
    const res = validateSignupDecisionInput({
      token: "",
      action: "approve",
      flavor: "palo-alto",
      row: makeTokenRow(),
      nowMs: NOW_MS,
    });
    expect(res).toEqual(
      expect.objectContaining({ ok: false, code: "missing_token" }),
    );
  });

  it("rejects invalid action", () => {
    const res = validateSignupDecisionInput({
      token: "tok_abc123",
      action: "delete",
      flavor: "palo-alto",
      row: makeTokenRow(),
      nowMs: NOW_MS,
    });
    expect(res).toEqual(
      expect.objectContaining({ ok: false, code: "invalid_action" }),
    );
  });

  it("rejects token not found", () => {
    const res = validateSignupDecisionInput({
      token: "tok_missing",
      action: "approve",
      flavor: "palo-alto",
      row: null,
      nowMs: NOW_MS,
    });
    expect(res).toEqual(
      expect.objectContaining({ ok: false, code: "token_not_found" }),
    );
  });

  it("rejects already used token", () => {
    const res = validateSignupDecisionInput({
      token: "tok_abc123",
      action: "approve",
      flavor: "palo-alto",
      row: makeTokenRow({ used_at: "2026-12-30T14:00:00.000Z" }),
      nowMs: NOW_MS,
    });
    expect(res).toEqual(
      expect.objectContaining({ ok: false, code: "token_used" }),
    );
  });

  it("rejects expired token", () => {
    const res = validateSignupDecisionInput({
      token: "tok_abc123",
      action: "approve",
      flavor: "palo-alto",
      row: makeTokenRow({ expires_at: "2026-12-30T14:59:59.000Z" }),
      nowMs: NOW_MS,
    });
    expect(res).toEqual(
      expect.objectContaining({ ok: false, code: "token_expired" }),
    );
  });

  it("rejects approve without flavor for flavorless signup", () => {
    const res = validateSignupDecisionInput({
      token: "tok_abc123",
      action: "approve",
      flavor: null,
      row: makeTokenRow({ target_flavor_id: null }),
      nowMs: NOW_MS,
    });
    expect(res).toEqual(
      expect.objectContaining({ ok: false, code: "missing_flavor" }),
    );
  });

  it("rejects invalid flavor id", () => {
    const res = validateSignupDecisionInput({
      token: "tok_abc123",
      action: "approve",
      flavor: "inexistente",
      row: makeTokenRow(),
      nowMs: NOW_MS,
    });
    expect(res).toEqual(
      expect.objectContaining({ ok: false, code: "invalid_flavor" }),
    );
  });

  it("simulates signup -> pending (null flavor) -> approve with chosen flavor", () => {
    const tokenRow = makeTokenRow({ target_flavor_id: null, used_at: null });
    const approved = validateSignupDecisionInput({
      token: tokenRow.token,
      action: "approve",
      flavor: "fanger",
      row: tokenRow,
      nowMs: NOW_MS,
    });
    expect(approved).toEqual({
      ok: true,
      action: "approve",
      decision: "approved",
      targetFlavorId: "fanger",
      requestType: "signup",
    });

    // Once used, the same token cannot be reused
    const reused = validateSignupDecisionInput({
      token: tokenRow.token,
      action: "approve",
      flavor: "palo-alto",
      row: { ...tokenRow, used_at: new Date(NOW_MS).toISOString() },
      nowMs: NOW_MS,
    });
    expect(reused).toEqual(
      expect.objectContaining({ ok: false, code: "token_used" }),
    );
  });

  it("allows reject without specifying a flavor", () => {
    const res = validateSignupDecisionInput({
      token: "tok_abc123",
      action: "reject",
      flavor: null,
      row: makeTokenRow({ target_flavor_id: null }),
      nowMs: NOW_MS,
    });
    expect(res).toEqual({
      ok: true,
      action: "reject",
      decision: "rejected",
      targetFlavorId: null,
      requestType: "signup",
    });
  });
});

describe("admin signup email html", () => {
  it("renders one confirmation button per configured flavor plus Reject and 7-day note", () => {
    const flavors = listConfiguredFlavors();
    const html = adminSignupEmailHtml({
      name: "Ana Prueba",
      email: "ana@example.com",
      requestedAt: "30/12/2026",
      rejectUrl: "https://app.example.com/signup-approval/confirm?token=t1&action=reject",
      approveButtons: flavors.map((fl) => ({
        flavorId: fl.id,
        label: `Aprobar en ${fl.agencyName}`,
        url: `https://app.example.com/signup-approval/confirm?token=t1&action=approve&flavor=${fl.id}`,
      })),
    });

    for (const fl of flavors) {
      expect(html).toContain(`Aprobar en ${fl.agencyName}`);
      expect(html).toContain(`flavor=${fl.id}`);
    }
    expect(html).toContain("/signup-approval/confirm?token=t1&amp;action=reject");
    expect(html).toContain("Rechazar");
    expect(html).toContain("7 días");
    expect(html).toContain("confirmación");
  });
});

describe("pre-auth neutrality", () => {
  it("manifest does not leak any agency flavor name or id", () => {
    const serialized = JSON.stringify(manifest()).toLowerCase();
    expect(serialized).toContain("companion");
    expect(serialized).not.toContain("palo-alto");
    expect(serialized).not.toContain("palo alto");
    expect(serialized).not.toContain("fanger");
  });

  it("LoginGate and LoginRegisterForm do not import flavors config", () => {
    const loginGatePath = path.resolve(
      process.cwd(),
      "components/auth/LoginGate.tsx",
    );
    const registerFormPath = path.resolve(
      process.cwd(),
      "components/auth/LoginRegisterForm.tsx",
    );
    const loginGateSrc = fs.readFileSync(loginGatePath, "utf8");
    const registerFormSrc = fs.readFileSync(registerFormPath, "utf8");

    expect(loginGateSrc).not.toContain("@/lib/flavors");
    expect(loginGateSrc).not.toContain("FLAVORS");
    expect(loginGateSrc).not.toContain("flavorAccessOffer");
    expect(registerFormSrc).not.toContain("@/lib/flavors");
    expect(registerFormSrc).not.toContain("paloalto");
    expect(registerFormSrc).not.toContain("fangerdesign");
  });

  it("store, config and flavorPublic do not statically bundle agency flavors", () => {
    const flavorPublicSrc = fs.readFileSync(
      path.resolve(process.cwd(), "lib/flavorPublic.ts"),
      "utf8",
    );
    const configSrc = fs.readFileSync(
      path.resolve(process.cwd(), "lib/supabase/config.ts"),
      "utf8",
    );
    const storeSrc = fs.readFileSync(
      path.resolve(process.cwd(), "lib/store.tsx"),
      "utf8",
    );

    expect(flavorPublicSrc.toLowerCase()).not.toContain("palo-alto");
    expect(flavorPublicSrc.toLowerCase()).not.toContain("fanger");
    expect(configSrc.toLowerCase()).not.toContain("palo-alto");
    expect(configSrc.toLowerCase()).not.toContain("fanger");
    expect(storeSrc).not.toMatch(/import\s+.*from\s+["']\.\/flavors["']/);
    expect(storeSrc).not.toContain("@/lib/flavors");
  });
});
