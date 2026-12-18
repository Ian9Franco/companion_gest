export const META_USAGE_THROTTLE_PCT = 70;
export const META_USAGE_MIN_COOLDOWN_SEC = 5 * 60;

export type MetaUsageSnapshot = {
  maxPct: number;
  /** Already converted to seconds (Meta sends estimated_time_to_regain_access in minutes). */
  estimatedTimeToRegainAccessSec: number;
  /** Seconds until the insights quota resets (X-FB-Ads-Insights-Throttle reset_time_duration). */
  resetTimeDurationSec?: number;
};

type UsageAccumulator = {
  maxPct: number;
  regainSec: number;
  resetSec: number;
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
    num(obj.app_id_util_pct),
    num(obj.ads_insights_util_pct),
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

function absorbUsageObject(acc: UsageAccumulator, raw: unknown): void {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
  const obj = raw as Record<string, unknown>;
  acc.maxPct = Math.max(acc.maxPct, maxPctFromObject(obj));
  // Meta sends estimated_time_to_regain_access in minutes; normalize to seconds.
  acc.regainSec = Math.max(acc.regainSec, num(obj.estimated_time_to_regain_access) * 60);
  // reset_time_duration is already in seconds.
  acc.resetSec = Math.max(acc.resetSec, num(obj.reset_time_duration));
}

/** Parse Meta Graph usage headers and return peak utilization + regain timer (seconds). */
export function parseMetaUsageHeaders(headers: Headers): MetaUsageSnapshot {
  const acc: UsageAccumulator = { maxPct: 0, regainSec: 0, resetSec: 0 };

  absorbUsageObject(acc, parseJsonHeader(headers.get("x-app-usage")));
  absorbUsageObject(acc, parseJsonHeader(headers.get("x-ad-account-usage")));

  const business = parseJsonHeader(headers.get("x-business-use-case-usage"));
  if (business) {
    for (const value of Object.values(business)) {
      if (Array.isArray(value)) {
        for (const entry of value) absorbUsageObject(acc, entry);
      } else {
        absorbUsageObject(acc, value);
      }
    }
  }

  const insightsThrottle = parseJsonHeader(headers.get("x-fb-ads-insights-throttle"));
  absorbUsageObject(acc, insightsThrottle);

  return {
    maxPct: acc.maxPct,
    estimatedTimeToRegainAccessSec: acc.regainSec,
    resetTimeDurationSec: acc.resetSec,
  };
}

/** Max of both regain timers (seconds). */
export function metaUsageRegainSeconds(snapshot: MetaUsageSnapshot): number {
  return Math.max(
    snapshot.estimatedTimeToRegainAccessSec || 0,
    snapshot.resetTimeDurationSec || 0,
  );
}

/** Conservative cooldown: at least five minutes whenever throttling is tripped. */
export function metaUsageCooldownSeconds(snapshot: MetaUsageSnapshot): number {
  return Math.max(META_USAGE_MIN_COOLDOWN_SEC, metaUsageRegainSeconds(snapshot));
}

export function shouldThrottleMetaUsage(snapshot: MetaUsageSnapshot): boolean {
  return (
    snapshot.maxPct >= META_USAGE_THROTTLE_PCT ||
    metaUsageRegainSeconds(snapshot) > 0
  );
}

export function metaUsageCooldownMessage(snapshot: MetaUsageSnapshot): string {
  const regain = metaUsageRegainSeconds(snapshot);
  if (regain > 0) {
    return `Uso de Meta al ${Math.round(snapshot.maxPct)}% · reintentar en ~${regain}s`;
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
