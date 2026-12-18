import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fingerprintMetaToken,
  hasMetaEncryptionKey,
  sealMetaToken,
  unsealMetaToken,
} from "./credentialCrypto";

afterEach(() => vi.unstubAllEnvs());

describe("credentialCrypto", () => {
  const keyB64 = Buffer.alloc(32, 7).toString("base64");

  it("seals and unseals a token bound to its flavorId via AAD", () => {
    vi.stubEnv("META_TOKEN_ENCRYPTION_KEY", keyB64);
    expect(hasMetaEncryptionKey()).toBe(true);

    const token = "EAAG_secret_meta_token_1234567890";
    const sealedA = sealMetaToken(token, "fanger");
    const sealedB = sealMetaToken(token, "fanger");

    expect(sealedA).not.toBe(sealedB); // random 12-byte IV
    expect(sealedA).not.toContain(token);
    expect(unsealMetaToken(sealedA, "fanger")).toBe(token);
    expect(() => unsealMetaToken(sealedA, "palo-alto")).toThrow();
  });

  it("produces deterministic HMAC fingerprints without exposing the secret", () => {
    vi.stubEnv("META_TOKEN_ENCRYPTION_KEY", keyB64);
    const fp1 = fingerprintMetaToken("EAAG_abc");
    const fp2 = fingerprintMetaToken("EAAG_abc");
    const fp3 = fingerprintMetaToken("EAAG_xyz");

    expect(fp1).toBe(fp2);
    expect(fp1).not.toBe(fp3);
    expect(fp1).not.toContain("EAAG");
  });
});
