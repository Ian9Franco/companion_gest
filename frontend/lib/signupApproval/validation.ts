import { isValidFlavorId } from "@/lib/flavors";

export const SIGNUP_TOKEN_TTL_DAYS = 7;
export const SIGNUP_TOKEN_TTL_MS = SIGNUP_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000;

export type SignupDecisionAction = "approve" | "reject";

export interface SignupTokenRow {
  token: string;
  user_id: string;
  used_at?: string | null;
  expires_at: string;
  target_flavor_id?: string | null;
}

export type TokenValidationResult =
  | {
      ok: true;
      action: SignupDecisionAction;
      decision: "approved" | "rejected";
      targetFlavorId: string | null;
      requestType: "signup" | "flavor_access";
    }
  | {
      ok: false;
      code:
        | "missing_token"
        | "invalid_action"
        | "token_not_found"
        | "token_used"
        | "token_expired"
        | "missing_flavor"
        | "invalid_flavor";
      message: string;
    };

export function validateSignupDecisionInput(params: {
  token?: string | null;
  action?: string | null;
  flavor?: string | null;
  row: SignupTokenRow | null;
  nowMs?: number;
}): TokenValidationResult {
  const token = (params.token ?? "").trim();
  if (!token) {
    return {
      ok: false,
      code: "missing_token",
      message: "Falta el token de aprobación.",
    };
  }

  const rawAction = (params.action ?? "").trim();
  if (rawAction !== "approve" && rawAction !== "reject") {
    return {
      ok: false,
      code: "invalid_action",
      message: "Acción inválida.",
    };
  }

  if (!params.row) {
    return {
      ok: false,
      code: "token_not_found",
      message: "El enlace de aprobación no es válido.",
    };
  }

  if (params.row.used_at) {
    return {
      ok: false,
      code: "token_used",
      message: "Este enlace ya fue utilizado.",
    };
  }

  const nowMs = params.nowMs ?? Date.now();
  const expiresMs = Date.parse(params.row.expires_at);
  if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
    return {
      ok: false,
      code: "token_expired",
      message: "Este enlace venció (validez de 7 días).",
    };
  }

  const requestType: "signup" | "flavor_access" = params.row.target_flavor_id
    ? "flavor_access"
    : "signup";

  if (rawAction === "reject") {
    return {
      ok: true,
      action: "reject",
      decision: "rejected",
      targetFlavorId: params.row.target_flavor_id ?? null,
      requestType,
    };
  }

  const chosenFlavor = (params.flavor ?? params.row.target_flavor_id ?? "").trim();
  if (!chosenFlavor) {
    return {
      ok: false,
      code: "missing_flavor",
      message: "Elegí un espacio (flavor) para aprobar esta solicitud.",
    };
  }

  if (!isValidFlavorId(chosenFlavor)) {
    return {
      ok: false,
      code: "invalid_flavor",
      message: "El espacio (flavor) seleccionado no existe.",
    };
  }

  return {
    ok: true,
    action: "approve",
    decision: "approved",
    targetFlavorId: chosenFlavor,
    requestType,
  };
}

export function buildTokenExpiryIso(nowMs = Date.now()): string {
  return new Date(nowMs + SIGNUP_TOKEN_TTL_MS).toISOString();
}
