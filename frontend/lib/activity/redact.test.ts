import { describe, expect, it } from "vitest";
import {
  buildActivityEvent,
  redactMetadata,
  redactString,
  resolveScreenLabel,
  sanitizePath,
} from "./redact";

describe("activity redaction", () => {
  it("redacts emails, JWTs, Bearer tokens, Meta tokens and API keys in strings", () => {
    const raw =
      "Error para usuario ian@agencia.com con Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc1234567890 token EAABsbCS1iHgBAZ1234567890abcdef key sk-proj-1234567890abcdef1234";
    const redacted = redactString(raw);
    expect(redacted).not.toContain("ian@agencia.com");
    expect(redacted).not.toContain("eyJhbGci");
    expect(redacted).not.toContain("EAABsbCS");
    expect(redacted).not.toContain("sk-proj-");
    expect(redacted).toContain("[redacted-email]");
    expect(redacted).toContain("[redacted-meta-token]");
    expect(redacted).toContain("[redacted-key]");
  });

  it("drops sensitive keys from metadata and strips message text on chat events", () => {
    const authMeta = redactMetadata(
      {
        password: "super-secret-password",
        access_token: "EAAB12345678901234567890",
        apiKey: "AIzaSyD12345678901234567890",
        email: "cliente@ejemplo.com",
        trigger: "manual",
        attempts: 2,
      },
      "auth",
    );
    expect(authMeta).toEqual({ trigger: "manual", attempts: 2 });

    const chatMeta = redactMetadata(
      {
        channel: "general",
        chatType: "general",
        length: 42,
        hasAttachments: true,
        body: "Este texto privado nunca debe viajar",
        content: "Tampoco este",
        extraUnallowedKey: "bloqueado",
      },
      "chat",
    );
    expect(chatMeta).toEqual({
      channel: "general",
      chatType: "general",
      length: 42,
      hasAttachments: true,
    });
  });

  it("truncates oversized metadata safely under 4 KB", () => {
    const huge = {
      items: Array.from({ length: 20 }, (_, i) => `valor-${i}-${"x".repeat(250)}`),
    };
    const meta = redactMetadata(huge, "sync");
    expect(JSON.stringify(meta).length).toBeLessThanOrEqual(4096);
    expect(meta._truncated).toBe(true);
  });

  it("strips query strings and hashes from paths and resolves screen labels", () => {
    expect(sanitizePath("/clients/cli_123?token=secret&email=a@b.com#section")).toBe(
      "/clients/cli_123",
    );
    expect(resolveScreenLabel("/clients/cli_123?foo=bar")).toBe("Ficha de cliente");
    expect(resolveScreenLabel("/pauta")).toBe("Pauta");
    expect(resolveScreenLabel("/")).toBe("Inicio");
  });

  it("builds a contract-compliant event with uuid, ISO date and truncated fields", () => {
    const ev = buildActivityEvent({
      flavor_id: "palo-alto",
      user_id: "11111111-1111-4111-8111-111111111111",
      user_display_name: "Ian",
      category: "sync",
      action: "sync.meta.completed." + "a".repeat(120),
      entity_type: "client",
      entity_id: "cli_1",
      entity_label: "Cliente " + "b".repeat(250),
      status: "error",
      error_message: "Fallo para ian@test.com " + "c".repeat(1200),
      source: "server",
      metadata: { durationMs: 850, tokenExpired: true, metaToken: "EAAB12345678901234567890" },
    });

    expect(ev.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(Number.isNaN(Date.parse(ev.occurred_at))).toBe(false);
    expect(ev.action.length).toBeLessThanOrEqual(80);
    expect((ev.entity_label ?? "").length).toBeLessThanOrEqual(200);
    expect((ev.error_message ?? "").length).toBeLessThanOrEqual(1000);
    expect(ev.error_message).not.toContain("ian@test.com");
    expect(ev.metadata).toEqual({ durationMs: 850, tokenExpired: true });
  });
});
