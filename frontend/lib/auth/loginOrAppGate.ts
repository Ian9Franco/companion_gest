export type LoginOrAppView =
  | "skeleton"
  | "login"
  | "pending"
  | "rejected"
  | "app";

export interface LoginOrAppGateInput {
  hydrated: boolean;
  authReady: boolean;
  currentUserId: string | null;
  hasCurrentUser: boolean;
  allowedFlavorIds: readonly string[];
  selectedFlavorId: string | null;
  pendingFlavorSelection: boolean;
  accountApprovalGate: "pending" | "rejected" | null;
  supabaseConfigured: boolean;
}

/**
 * Decide qué mostrar en el gate de auth.
 * Si ya hay identidad + membresía (sesión real o snapshot de UI), entra a la app
 * aunque la revalidación de Supabase siga en curso. El snapshot nunca autoriza datos.
 */
export function resolveLoginOrAppView(input: LoginOrAppGateInput): LoginOrAppView {
  if (input.accountApprovalGate === "pending") return "pending";
  if (input.accountApprovalGate === "rejected") return "rejected";
  if (input.pendingFlavorSelection) return "login";

  const hasIdentity = Boolean(input.hasCurrentUser || input.currentUserId);
  const memberOfSelectedFlavor =
    !input.supabaseConfigured ||
    Boolean(
      input.selectedFlavorId &&
        input.allowedFlavorIds.includes(input.selectedFlavorId),
    );
  const sessionReady = hasIdentity && memberOfSelectedFlavor;
  if (sessionReady) return "app";

  if (!input.hydrated || !input.authReady) return "skeleton";
  return "login";
}
