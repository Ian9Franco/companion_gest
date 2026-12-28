import { describe, expect, it } from "vitest";
import {
  classifyMetaSyncResponse,
  initialMetaSyncProgress,
  isTokenExpiredErrorText,
  META_TOKEN_EXPIRED_UI_MESSAGE,
  metaSyncPercent,
  reduceMetaSyncProgress,
} from "./metaSyncState";

describe("metaSyncPercent", () => {
  it("returns 0..100", () => {
    expect(metaSyncPercent(0, 8)).toBe(0);
    expect(metaSyncPercent(3, 8)).toBe(38);
    expect(metaSyncPercent(8, 8)).toBe(100);
  });
});

describe("isTokenExpiredErrorText", () => {
  it("detects expired or revoked Meta token messages", () => {
    expect(isTokenExpiredErrorText("El token de Meta venció, hay que renovarlo")).toBe(true);
    expect(isTokenExpiredErrorText(META_TOKEN_EXPIRED_UI_MESSAGE)).toBe(true);
    expect(isTokenExpiredErrorText("OAuthException: Error validating access token: Session has expired")).toBe(true);
    expect(isTokenExpiredErrorText("OAuth token revoked")).toBe(true);
    expect(isTokenExpiredErrorText("Rate limit reached")).toBe(false);
    expect(isTokenExpiredErrorText("Account act_190123 failed")).toBe(false);
    expect(isTokenExpiredErrorText(null)).toBe(false);
  });
});

describe("classifyMetaSyncResponse", () => {
  it("treats HTTP 200 with tokenExpired: true as error", () => {
    const res = classifyMetaSyncResponse(true, 200, {
      configured: true,
      tokenExpired: true,
      processed: 3,
      succeeded: 0,
      failed: 3,
    });
    expect(res.ok).toBe(false);
    expect(res.tokenExpired).toBe(true);
    expect(res.partial).toBe(false);
    expect(res.message).toBe(META_TOKEN_EXPIRED_UI_MESSAGE);
  });

  it("treats HTTP 200 with configured: false as unconfigured warning", () => {
    const res = classifyMetaSyncResponse(true, 200, {
      configured: false,
      processed: 0,
      succeeded: 0,
      failed: 0,
    });
    expect(res.ok).toBe(false);
    expect(res.unconfigured).toBe(true);
    expect(res.tokenExpired).toBe(false);
    expect(res.message).toMatch(/Sin token de Meta conectado/i);
  });

  it("treats HTTP 200 with succeeded: 0 and failed > 0 as error using first result error", () => {
    const res = classifyMetaSyncResponse(true, 200, {
      configured: true,
      processed: 2,
      succeeded: 0,
      failed: 2,
      results: [{ error: "Sin permisos sobre act_123" }, { error: "Otro error" }],
    });
    expect(res.ok).toBe(false);
    expect(res.tokenExpired).toBe(false);
    expect(res.partial).toBe(false);
    expect(res.message).toBe("Sin permisos sobre act_123");
  });

  it("treats HTTP 200 with succeeded > 0 and failed > 0 as partial warning", () => {
    const res = classifyMetaSyncResponse(true, 200, {
      configured: true,
      processed: 3,
      succeeded: 2,
      failed: 1,
    });
    expect(res.ok).toBe(true);
    expect(res.partial).toBe(true);
    expect(res.succeededCount).toBe(2);
    expect(res.failedCount).toBe(1);
    expect(res.message).toBe("2 actualizados · 1 con error");
  });
});

describe("reduceMetaSyncProgress", () => {
  it("tracks a batch through completion with partial state when some fail", () => {
    let s = initialMetaSyncProgress();
    s = reduceMetaSyncProgress(s, { type: "start_batch", total: 2 });
    expect(s.status).toBe("running");

    s = reduceMetaSyncProgress(s, {
      type: "client_start",
      clientName: "Urbano",
      index: 0,
      total: 2,
    });
    expect(s.currentClientName).toBe("Urbano");

    s = reduceMetaSyncProgress(s, { type: "client_result", ok: true });
    expect(s.completed).toBe(1);
    expect(s.succeededCount).toBe(1);

    s = reduceMetaSyncProgress(s, {
      type: "client_start",
      clientName: "Otro",
      index: 1,
      total: 2,
    });
    s = reduceMetaSyncProgress(s, { type: "client_result", ok: false, cooldown: true });
    expect(s.failedCount).toBe(1);
    expect(s.errorSummary).toMatch(/cooldown/i);

    s = reduceMetaSyncProgress(s, { type: "finish" });
    expect(s.status).toBe("done");
    expect(s.partial).toBe(true);
    expect(s.percent).toBe(100);
    expect(s.doneShownAt).toBeTypeOf("number");
  });

  it("finishes in error state when tokenExpired is true even if a prior account succeeded", () => {
    let s = initialMetaSyncProgress();
    s = reduceMetaSyncProgress(s, { type: "start_batch", total: 3 });
    s = reduceMetaSyncProgress(s, { type: "client_result", ok: true });
    s = reduceMetaSyncProgress(s, {
      type: "client_result",
      ok: false,
      tokenExpired: true,
      errorMessage: META_TOKEN_EXPIRED_UI_MESSAGE,
    });
    s = reduceMetaSyncProgress(s, { type: "finish" });
    expect(s.status).toBe("error");
    expect(s.tokenExpired).toBe(true);
    expect(s.partial).toBe(false);
    expect(s.errorSummary).toBe(META_TOKEN_EXPIRED_UI_MESSAGE);
  });

  it("finishes in error state when all accounts fail", () => {
    let s = initialMetaSyncProgress();
    s = reduceMetaSyncProgress(s, { type: "start_batch", total: 1 });
    s = reduceMetaSyncProgress(s, {
      type: "client_result",
      ok: false,
      errorMessage: "Falla de Graph API",
    });
    s = reduceMetaSyncProgress(s, { type: "finish" });
    expect(s.status).toBe("error");
    expect(s.errorSummary).toBe("Falla de Graph API");
  });
});