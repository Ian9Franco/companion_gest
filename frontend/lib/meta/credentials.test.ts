import { afterEach, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  isAccountAllowedForToken,
  withAdAccountGraph,
} from "@/lib/meta/accountGraph";
import { fingerprintMetaToken, sealMetaToken } from "@/lib/meta/credentialCrypto";
import {
  getMetaCredentialFlavorIds,
  loadMetaCredentialState,
  withMetaFlavorCredentials,
  withMetaFlavorCredentialsAsync,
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

it("enforces per-token allowed_account_ids when resolving graph access", async () => {
  vi.stubEnv("META_TOKEN_ENCRYPTION_KEY", Buffer.alloc(32, 9).toString("base64"));
  const t1 = sealMetaToken("token-user-ian-1234567890", "fanger");
  const t2 = sealMetaToken("token-user-colleague-1234567890", "fanger");

  const fakeDb = {
    from: () => ({
      select: () => ({
        eq: () => ({
          order: async () => ({
            data: [
              {
                id: "1",
                label: "Ian",
                encrypted_token: t1,
                token_fingerprint: fingerprintMetaToken("token-user-ian-1234567890"),
                status: "active",
                allowed_account_ids: ["act_111"],
              },
              {
                id: "2",
                label: "Colleague",
                encrypted_token: t2,
                token_fingerprint: fingerprintMetaToken("token-user-colleague-1234567890"),
                status: "active",
                allowed_account_ids: ["act_222"],
              },
            ],
            error: null,
          }),
        }),
      }),
    }),
  } as unknown as SupabaseClient;

  const state = await loadMetaCredentialState(fakeDb, "fanger");
  expect(
    isAccountAllowedForToken("token-user-ian-1234567890", "act_111", state.tokenAllowedAccounts),
  ).toBe(true);
  expect(
    isAccountAllowedForToken("token-user-ian-1234567890", "act_999", state.tokenAllowedAccounts),
  ).toBe(false);

  const op = vi.fn(async (token: string) => token);
  await expect(
    withMetaFlavorCredentialsAsync(fakeDb, "fanger", () => withAdAccountGraph("act_222", op), {
      state,
    }),
  ).resolves.toBe("token-user-colleague-1234567890");
  await expect(
    withMetaFlavorCredentialsAsync(fakeDb, "fanger", () => withAdAccountGraph("act_999", op), {
      state,
    }),
  ).rejects.toMatchObject({ status: 403 });
  expect(op.mock.calls).toEqual([["token-user-colleague-1234567890"]]);
});
