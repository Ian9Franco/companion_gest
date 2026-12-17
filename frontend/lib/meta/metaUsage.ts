export const META_USAGE_THROTTLE_PCT = 70;

export type MetaUsageSnapshot = {
  maxPct: number;
  estimatedTimeToRegainAccessSec: number;
};

function num(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

function maxPctFromObject(obj: Record<string, unknown>): number {
  return Math.max(
    num(obj.call_count),
    num(obj.total_cputime),
    num(obj.total_time),
    num(obj.acc_id_util_pct),
  );
}

function parseJsonHeader(raw: string | null): Record<string, unknown> | null {
  if (!raw?.trim()) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return null;
  }
  return null;
}

/** Parse Meta Graph usage headers and return peak utilization + regain timer. */
export function parseMetaUsageHeaders(headers: Headers): MetaUsageSnapshot {
  let maxPct = 0;
  let estimatedTimeToRegainAccessSec = 0;

  const app = parseJsonHeader(headers.get("x-app-usage"));
  if (app) maxPct = Math.max(maxPct, maxPctFromObject(app));

  const adAccount = parseJsonHeader(headers.get("x-ad-account-usage"));
  if (adAccount) maxPct = Math.max(maxPct, maxPctFromObject(adAccount));

  const business = parseJsonHeader(headers.get("x-business-use-case-usage"));
  if (business) {
    for (const value of Object.values(business)) {
      if (Array.isArray(value)) {
        for (const entry of value) {
          if (entry && typeof entry === "object") {
            const row = entry as Record<string, unknown>;
            maxPct = Math.max(maxPct, maxPctFromObject(row));
            estimatedTimeToRegainAccessSec = Math.max(
              estimatedTimeToRegainAccessSec,
              num(row.estimated_time_to_regain_access),
            );
          }
        }
      } else if (value && typeof value === "object") {
        maxPct = Math.max(maxPct, maxPctFromObject(value as Record<string, unknown>));
      }
    }
  }

  return { maxPct, estimatedTimeToRegainAccessSec };
}

export function shouldThrottleMetaUsage(snapshot: MetaUsageSnapshot): boolean {
  return (
    snapshot.maxPct >= META_USAGE_THROTTLE_PCT ||
    snapshot.estimatedTimeToRegainAccessSec > 0
  );
}

export function metaUsageCooldownMessage(snapshot: MetaUsageSnapshot): string {
  if (snapshot.estimatedTimeToRegainAccessSec > 0) {
    return `Uso de Meta al ${Math.round(snapshot.maxPct)}% · reintentar en ~${snapshot.estimatedTimeToRegainAccessSec}s`;
  }
  return `Uso de Meta al ${Math.round(snapshot.maxPct)}% (≥${META_USAGE_THROTTLE_PCT}%) — sync pausado para evitar throttling`;
}

/** Remove access_token from Graph pagination URLs so tokens never appear in logs. */
export function stripAccessTokenFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    parsed.searchParams.delete("access_token");
    return parsed.toString();
  } catch {
    return url.replace(/([?&])access_token=[^&]*&?/gi, "$1").replace(/[?&]$/, "");
  }
}