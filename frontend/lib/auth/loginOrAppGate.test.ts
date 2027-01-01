import { describe, expect, it } from "vitest";
import { resolveLoginOrAppView } from "./loginOrAppGate";

const signedIn = {
  hydrated: true,
  authReady: false,
  currentUserId: "user-1",
  hasCurrentUser: true,
  allowedFlavorIds: ["flavor-a", "flavor-b"],
  selectedFlavorId: "flavor-a",
  pendingFlavorSelection: false,
  accountApprovalGate: null,
  supabaseConfigured: true,
} as const;

describe("resolveLoginOrAppView", () => {
  it("entra a la app con snapshot aunque la sesión todavía se esté revalidando", () => {
    expect(resolveLoginOrAppView(signedIn)).toBe("app");
  });

  it("muestra skeleton solo si no hay identidad y la auth no resolvió", () => {
    expect(
      resolveLoginOrAppView({
        ...signedIn,
        currentUserId: null,
        hasCurrentUser: false,
        allowedFlavorIds: [],
        selectedFlavorId: null,
        hydrated: false,
        authReady: false,
      }),
    ).toBe("skeleton");
  });

  it("muestra login solo cuando no hay sesión válida", () => {
    expect(
      resolveLoginOrAppView({
        ...signedIn,
        authReady: true,
        currentUserId: null,
        hasCurrentUser: false,
        allowedFlavorIds: [],
        selectedFlavorId: null,
      }),
    ).toBe("login");
  });

  it("no manda a login si hay usuario pero las membresías todavía no cargaron y auth no cerró", () => {
    expect(
      resolveLoginOrAppView({
        ...signedIn,
        allowedFlavorIds: [],
        authReady: false,
      }),
    ).toBe("skeleton");
  });

  it("respeta aprobación pendiente y selector post-login", () => {
    expect(
      resolveLoginOrAppView({ ...signedIn, accountApprovalGate: "pending" }),
    ).toBe("pending");
    expect(
      resolveLoginOrAppView({ ...signedIn, pendingFlavorSelection: true }),
    ).toBe("login");
  });
});
