import { describe, expect, it } from "vitest";
import {
  CREDENTIAL_TEST_MIN_GAP_MS,
  CREDENTIAL_TEST_WINDOW_MS,
  evaluateCredentialTestRateLimit,
  validateMetaTokenFormat,
} from "./credentialService";

describe("validateMetaTokenFormat", () => {
  it("rejects short or whitespace-containing tokens", () => {
    expect(() => validateMetaTokenFormat("short")).toThrow();
    expect(() => validateMetaTokenFormat("EAAG_token with spaces 123456")).toThrow();
    expect(validateMetaTokenFormat("  EAAG_valid_token_1234567890  ")).toBe(
      "EAAG_valid_token_1234567890",
    );
  });
});

describe("evaluateCredentialTestRateLimit", () => {
  it("enforces minimum 30s gap between tests", () => {
    const now = Date.UTC(2026, 11, 18, 12, 0, 0);
    const tenSecAgo = new Date(now - 10_000).toISOString();
    const res = evaluateCredentialTestRateLimit([tenSecAgo], now);
    expect(res.allowed).toBe(false);
    expect(res.retryAfterSec).toBe(20);
  });

  it("enforces max 5 tests per 10 minutes", () => {
    const now = Date.UTC(2026, 11, 18, 12, 10, 0);
    const attempts = [1, 2, 3, 4, 5].map((minsAgo) =>
      new Date(now - minsAgo * 60_000).toISOString(),
    );
    expect(CREDENTIAL_TEST_MIN_GAP_MS).toBe(30_000);
    expect(CREDENTIAL_TEST_WINDOW_MS).toBe(600_000);

    const res = evaluateCredentialTestRateLimit(attempts, now);
    expect(res.allowed).toBe(false);
    expect(res.retryAfterSec).toBeGreaterThan(0);
  });
});
