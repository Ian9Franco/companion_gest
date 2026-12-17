import { describe, expect, it } from "vitest";
import {
  META_USAGE_THROTTLE_PCT,
  metaUsageCooldownMessage,
  parseMetaUsageHeaders,
  shouldThrottleMetaUsage,
  stripAccessTokenFromUrl,
} from "./metaUsage";

describe("parseMetaUsageHeaders", () => {
  it("reads max utilization across app, ad account, and business headers", () => {
    const headers = new Headers({
      "x-app-usage": JSON.stringify({ call_count: 40, total_time: 72, total_cputime: 10 }),
      "x-ad-account-usage": JSON.stringify({ acc_id_util_pct: 65 }),
      "x-business-use-case-usage": JSON.stringify({
        "123": [{ type: "ads_read", call_count: 88, estimated_time_to_regain_access: 0 }],
      }),
    });
    const usage = parseMetaUsageHeaders(headers);
    expect(usage.maxPct).toBe(88);
    expect(usage.estimatedTimeToRegainAccessSec).toBe(0);
  });

  it("captures estimated_time_to_regain_access from business header", () => {
    const headers = new Headers({
      "x-business-use-case-usage": JSON.stringify({
        biz: [{ estimated_time_to_regain_access: 120, call_count: 10 }],
      }),
    });
    const usage = parseMetaUsageHeaders(headers);
    expect(usage.estimatedTimeToRegainAccessSec).toBe(120);
  });
});

describe("shouldThrottleMetaUsage", () => {
  it(`throttles at ${META_USAGE_THROTTLE_PCT}%`, () => {
    expect(shouldThrottleMetaUsage({ maxPct: META_USAGE_THROTTLE_PCT, estimatedTimeToRegainAccessSec: 0 })).toBe(true);
    expect(shouldThrottleMetaUsage({ maxPct: META_USAGE_THROTTLE_PCT - 1, estimatedTimeToRegainAccessSec: 0 })).toBe(false);
  });

  it("throttles when regain timer is positive", () => {
    expect(shouldThrottleMetaUsage({ maxPct: 10, estimatedTimeToRegainAccessSec: 1 })).toBe(true);
  });
});

describe("metaUsageCooldownMessage", () => {
  it("mentions regain seconds when provided", () => {
    expect(metaUsageCooldownMessage({ maxPct: 80, estimatedTimeToRegainAccessSec: 90 })).toMatch(/90s/);
  });
});

describe("stripAccessTokenFromUrl", () => {
  it("removes access_token query params from paging URLs", () => {
    const url =
      "https://graph.facebook.com/v24.0/next?access_token=SECRET&limit=100&after=cursor";
    expect(stripAccessTokenFromUrl(url)).toBe(
      "https://graph.facebook.com/v24.0/next?limit=100&after=cursor",
    );
    expect(stripAccessTokenFromUrl(url)).not.toContain("SECRET");
  });
});