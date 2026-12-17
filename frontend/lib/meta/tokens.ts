import { MetaApiError } from "@/lib/meta/graph";

export const META_TOKEN_EXPIRED_MESSAGE =
  "El token de Meta venció, hay que renovarlo";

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