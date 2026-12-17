import { MetaApiError } from "@/lib/meta/graph";

export const META_TOKEN_EXPIRED_MESSAGE =
  "El token de Meta venció, hay que renovarlo";

export type MetaTokenKind = "system" | "user";

export function getMetaUserToken(): string | null {
  const token = process.env.META_USER_TOKEN?.trim();
  return token || null;
}

export function getMetaTokenCandidates(): { kind: MetaTokenKind; token: string }[] {
  const out: { kind: MetaTokenKind; token: string }[] = [];
  const system = process.env.META_SYSTEM_USER_TOKEN?.trim();
  const user = getMetaUserToken();
  if (system) out.push({ kind: "system", token: system });
  if (user) out.push({ kind: "user", token: user });
  return out;
}

/** True when at least one server-side Meta token is configured. */
export function hasAnyMetaToken(): boolean {
  return getMetaTokenCandidates().length > 0;
}

/** Graph error codes that often mean “try the other token”. */
export function isMetaAccountAccessError(code?: number, subcode?: number): boolean {
  if (code === 100 || code === 200) return true;
  // Permission / account not visible to this token
  if (code === 10 && subcode === 1487694) return true;
  return false;
}

export function isMetaTokenExpiredError(code?: number): boolean {
  return code === 190;
}

export function isMetaRateLimitError(code?: number, message?: string): boolean {
  if (code === 17 || code === 4 || code === 80004) return true;
  if (message && /user request limit reached/i.test(message)) return true;
  return false;
}

export function formatMetaErrorMessage(err: MetaApiError | Error): string {
  if (err instanceof MetaApiError) {
    if (isMetaTokenExpiredError(err.code)) return META_TOKEN_EXPIRED_MESSAGE;
    return err.message?.slice(0, 500) || "Error de Meta API";
  }
  return err.message?.slice(0, 500) || "Error desconocido";
}