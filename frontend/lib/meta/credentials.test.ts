import { afterEach, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { withAdAccountGraph } from "@/lib/meta/accountGraph";
import { fingerprintMetaToken, sealMetaToken } from "@/lib/meta/credentialCrypto";
import {
  getMetaCredentialFlavorIds,
  loadMetaCredentialState,
  withMetaFlavorCredentials,
} from "@/lib/meta/credentials";
import { MetaApiError } from "@/lib/meta/graph";

afterEach(() => vi.unstubAllEnvs());

it("tries only the active flavor credentials, including multiple tokens and concurrent runs", async () => {
  vi.stubEnv("META_TOKEN_ENV_BY_FLAVOR", JSON.stringify({
    "palo-alto": ["META_PALO_TOKEN"],
    fanger: ["META_FANGER_TOKEN", "META_COLLAB_TOKEN"],
  }));
  vi.stubEnv("META_PALO_TOKEN", "palo");
  vi.stubEnv("META_FANGER_TOKEN", "fanger");
  vi.stubEnv("META_COLLAB_TOKEN", "collab");
  vi.stubEnv("META_SYSTEM_USER_TOKEN", "legacy");

  const fanger = vi.fn(async (token: string) => {
    if (token === "fanger") throw new MetaApiError("Expired", 401, 190);
    return token;
  });
  const palo = vi.fn(async (token: string) => token);
  expect(await Promise.all([
    withMetaFlavorCredentials("palo-alto", () => withAdAccountGraph("act_1", palo)),
    withMetaFlavorCredentials("fanger", () => withAdAccountGraph("act_1", fanger)),
  ])).toEqual(["palo", "collab"]);
  expect(fanger.mock.calls).toEqual([["fanger"], ["collab"]]);
  expect(palo.mock.calls).toEqual([["palo"]]);
  expect(getMetaCredentialFlavorIds()).toEqual(["palo-alto", "fanger"]);
  await expect(withMetaFlavorCredentials("new-flavor", () => withAdAccountGraph("act_1", palo)))
    .rejects.toMatchObject({ status: 503 });
  expect(palo.mock.calls).toEqual([["palo"]]);
});

it("keeps legacy mode when unset and fails closed on invalid scoped configuration", async () => {
  vi.stubEnv("META_TOKEN_ENV_BY_FLAVOR", undefined);
  vi.stubEnv("META_SYSTEM_USER_TOKEN", "legacy");
  const op = vi.fn(async (token: string) => token);
  await expect(withMetaFlavorCredentials("palo-alto", () => withAdAccountGraph("act_1", op))).resolves.toBe("legacy");

  vi.stubEnv("META_TOKEN_ENV_BY_FLAVOR", "{");
  expect(getMetaCredentialFlavorIds()).toEqual([]);
  await expect(withMetaFlavorCredentials("palo-alto", () => withAdAccountGraph("act_1", op)))
    .rejects.toMatchObject({ status: 503 });
  expect(op.mock.calls).toEqual([["legacy"]]);
});

it("loads multiple active DB tokens for a flavor and ignores invalid rows", async () => {
  vi.stubEnv("META_TOKEN_ENCRYPTION_KEY", Buffer.alloc(32, 7).toString("base64"));
  const t1 = sealMetaToken("token-portfolio-one-1234567890", "fanger");
  const t2 = sealMetaToken("token-portfolio-two-1234567890", "fanger");
  const tInvalid = sealMetaToken("token-expired-999999999999999", "fanger");

  const fakeDb = {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: async () => ({
            data: [
              {
                id: "1",
                label: "Portfolio 1",
                encrypted_token: t1,
                token_fingerprint: fingerprintMetaToken("token-portfolio-one-1234567890"),
                status: "active",
              },
              {
                id: "2",
                label: "Expired",
                encrypted_token: tInvalid,
                token_fingerprint: fingerprintMetaToken("token-expired-999999999999999"),
                status: "invalid",
              },
              {
                id: "3",
                label: "Portfolio 2",
                encrypted_token: t2,
                token_fingerprint: fingerprintMetaToken("token-portfolio-two-1234567890"),
                status: "active",
              },
            ],
            error: null,
          }),
        }),
      }),
    }),
  } as unknown as SupabaseClient;

  const state = await loadMetaCredentialState(fakeDb, "fanger");
  expect(state.source).toBe("db");
  expect(state.dbStatus).toBe("active");
  expect(state.tokens).toEqual([
    "token-portfolio-one-1234567890",
    "token-portfolio-two-1234567890",
  ]);
});
