export const TELEMETRY_CONSENT_VERSION = "v1";

const CACHE_PREFIX = "companion:telemetry-consent";
const PENDING_SIGNUP_KEY = "companion:telemetry-consent:pending";

export interface TelemetryConsentState {
  version: string;
  optIn: boolean;
  decidedAt: string;
}

function userCacheKey(userId: string): string {
  return `${CACHE_PREFIX}:${userId}`;
}

export function readCachedConsent(userId: string): TelemetryConsentState | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    const raw = window.localStorage.getItem(userCacheKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TelemetryConsentState>;
    if (
      parsed.version !== TELEMETRY_CONSENT_VERSION ||
      typeof parsed.optIn !== "boolean"
    ) {
      return null;
    }
    return {
      version: parsed.version,
      optIn: parsed.optIn,
      decidedAt: typeof parsed.decidedAt === "string" ? parsed.decidedAt : "",
    };
  } catch {
    return null;
  }
}

export function writeCachedConsent(userId: string, state: TelemetryConsentState): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    window.localStorage.setItem(userCacheKey(userId), JSON.stringify(state));
  } catch {
    /* ignore storage quota */
  }
}

export function readPendingSignupConsent(): boolean | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PENDING_SIGNUP_KEY);
    if (raw === "true") return true;
    if (raw === "false") return false;
    return null;
  } catch {
    return null;
  }
}

export function writePendingSignupConsent(optIn: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PENDING_SIGNUP_KEY, optIn ? "true" : "false");
  } catch {
    /* ignore */
  }
}

export function clearPendingSignupConsent(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(PENDING_SIGNUP_KEY);
  } catch {
    /* ignore */
  }
}
