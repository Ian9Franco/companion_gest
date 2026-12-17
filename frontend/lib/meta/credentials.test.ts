import { afterEach, expect, it, vi } from "vitest";
import { withAdAccountGraph } from "@/lib/meta/accountGraph";
import { getMetaCredentialFlavorIds, withMetaFlavorCredentials } from "@/lib/meta/credentials";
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
