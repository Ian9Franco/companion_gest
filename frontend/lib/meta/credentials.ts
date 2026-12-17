import { AsyncLocalStorage } from "node:async_hooks";

const legacyTokenNames = ["META_SYSTEM_USER_TOKEN", "META_USER_TOKEN"];
export type MetaGraphRuntime = {
  rateLimited: boolean;
  cooldownMessage?: string;
  peakUsagePct: number;
};

export function createMetaGraphRuntime(): MetaGraphRuntime {
  return { rateLimited: false, peakUsagePct: 0 };
}

const credentialContext = new AsyncLocalStorage<{
  tokens: string[];
  accountTokens: Map<string, string>;
  runtime: MetaGraphRuntime;
}>();

function configuredTokens(names: string[]): string[] {
  return [...new Set(names.map((name) => process.env[name]?.trim()).filter((token): token is string => Boolean(token)))];
}

/** Null means the installation still uses the legacy, shared credentials. */
function tokensByFlavor(): Map<string, string[]> | null {
  const raw = process.env.META_TOKEN_ENV_BY_FLAVOR;
  if (raw === undefined) return null;

  const byFlavor = new Map<string, string[]>();
  try {
    const config: unknown = JSON.parse(raw);
    if (!config || typeof config !== "object" || Array.isArray(config)) return byFlavor;
    for (const [flavor, names] of Object.entries(config)) {
      if (!Array.isArray(names) || !names.every((name) => typeof name === "string" && /^META_[A-Z0-9_]*TOKEN[A-Z0-9_]*$/.test(name) && name !== "META_TOKEN_ENV_BY_FLAVOR")) {
        continue;
      }
      const tokens = configuredTokens(names);
      if (tokens.length) byFlavor.set(flavor, tokens);
    }
  } catch {
    // An invalid scoped configuration must never fall back to shared credentials.
  }
  return byFlavor;
}

export function getMetaCredentialFlavorIds(): string[] | null {
  const byFlavor = tokensByFlavor();
  return byFlavor ? [...byFlavor.keys()] : null;
}

export function isMetaAdsConfigured(flavor?: string): boolean {
  const byFlavor = tokensByFlavor();
  if (!byFlavor) return configuredTokens(legacyTokenNames).length > 0;
  return flavor === undefined ? byFlavor.size > 0 : byFlavor.has(flavor);
}

export function withMetaFlavorCredentials<T>(
  flavor: string,
  run: () => T,
  options?: { runtime?: MetaGraphRuntime },
): T {
  const byFlavor = tokensByFlavor();
  const tokens = byFlavor ? (byFlavor.get(flavor) ?? []) : configuredTokens(legacyTokenNames);
  const parent = credentialContext.getStore();
  const runtime = options?.runtime ?? parent?.runtime ?? createMetaGraphRuntime();
  const accountTokens = parent?.accountTokens ?? new Map<string, string>();
  return credentialContext.run({ tokens, accountTokens, runtime }, run);
}

export function getMetaCredentialContext() {
  return credentialContext.getStore();
}

export function getMetaGraphRuntime(): MetaGraphRuntime | undefined {
  return credentialContext.getStore()?.runtime;
}
