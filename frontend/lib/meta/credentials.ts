import { AsyncLocalStorage } from "node:async_hooks";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  fingerprintMetaToken,
  hasMetaEncryptionKey,
  unsealMetaToken,
} from "@/lib/meta/credentialCrypto";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";

const legacyTokenNames = ["META_SYSTEM_USER_TOKEN", "META_USER_TOKEN"];

export type MetaGraphRuntime = {
  rateLimited: boolean;
  cooldownMessage?: string;
  peakUsagePct: number;
  /** Seconds until Meta allows the next call (minimum conservative floor applied by callers). */
  regainAfterSec?: number;
};

export type MetaCredentialSource = "db" | "env" | "legacy" | "none";

export type MetaCredentialState = {
  flavorId: string;
  tokens: string[];
  source: MetaCredentialSource;
  dbRowExists?: boolean;
  dbStatus?: "active" | "invalid";
  fingerprint?: string;
  error?: string;
};

export type MetaCredentialDbRow = {
  encrypted_token?: string | null;
  token_fingerprint?: string | null;
  status?: string | null;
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
  return [
    ...new Set(
      names
        .map((name) => process.env[name]?.trim())
        .filter((token): token is string => Boolean(token)),
    ),
  ];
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
      if (
        !Array.isArray(names) ||
        !names.every(
          (name) =>
            typeof name === "string" &&
            /^META_[A-Z0-9_]*TOKEN[A-Z0-9_]*$/.test(name) &&
            name !== "META_TOKEN_ENV_BY_FLAVOR",
        )
      ) {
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

/** Env/legacy resolution (no DB). Used by tests and as fallback after DB resolution. */
function resolveEnvState(flavorId: string): MetaCredentialState {
  const byFlavor = tokensByFlavor();
  if (byFlavor) {
    const tokens = byFlavor.get(flavorId) ?? [];
    return {
      flavorId,
      tokens,
      source: tokens.length ? "env" : "none",
      error: tokens.length ? undefined : "no_credentials_for_flavor",
    };
  }

  const legacy = configuredTokens(legacyTokenNames);
  if (legacy.length) {
    return { flavorId, tokens: legacy, source: "legacy" };
  }
  return { flavorId, tokens: [], source: "none", error: "no_credentials_configured" };
}

export function getMetaCredentialFlavorIds(): string[] | null {
  const byFlavor = tokensByFlavor();
  return byFlavor ? [...byFlavor.keys()] : null;
}

/**
 * Flavor ids that can resolve credentials, including DB-stored active rows.
 * Null keeps the legacy "any flavor" behavior when META_TOKEN_ENV_BY_FLAVOR is unset.
 */
export async function getMetaCredentialFlavorIdsAsync(
  db: SupabaseClient,
): Promise<string[] | null> {
  const byFlavor = tokensByFlavor();
  if (!byFlavor) return null;

  const ids = new Set(byFlavor.keys());
  try {
    const { data, error } = await db
      .from("flavor_meta_credentials")
      .select("flavor_id, status")
      .eq("status", "active");
    if (!error) {
      for (const row of data ?? []) {
        const flavorId = String((row as { flavor_id?: unknown })?.flavor_id ?? "").trim();
        if (flavorId) ids.add(flavorId);
      }
    } else if (!isSupabaseSchemaCacheMiss(error)) {
      // Fail closed: without a readable credential table only scoped env flavors count.
    }
  } catch {
    // Fail closed.
  }
  return [...ids];
}

export function isMetaAdsConfigured(flavor?: string): boolean {
  const byFlavor = tokensByFlavor();
  if (!byFlavor) return configuredTokens(legacyTokenNames).length > 0;
  return flavor === undefined ? byFlavor.size > 0 : byFlavor.has(flavor);
}

async function hasActiveDbCredential(db: SupabaseClient): Promise<boolean> {
  try {
    const { data, error } = await db
      .from("flavor_meta_credentials")
      .select("flavor_id")
      .eq("status", "active")
      .limit(1);
    if (error) return false;
    return (data ?? []).length > 0;
  } catch {
    return false;
  }
}

export async function isMetaAdsConfiguredAsync(
  db: SupabaseClient,
  flavor?: string,
): Promise<boolean> {
  if (flavor !== undefined) {
    const state = await loadMetaCredentialState(db, flavor);
    return state.tokens.length > 0;
  }

  if (isMetaAdsConfigured()) return true;
  return hasActiveDbCredential(db);
}

async function loadDbCredentialRow(
  db: SupabaseClient,
  flavorId: string,
): Promise<{ row: MetaCredentialDbRow | null; failed: boolean }> {
  try {
    const { data, error } = await db
      .from("flavor_meta_credentials")
      .select("encrypted_token, token_fingerprint, status")
      .eq("flavor_id", flavorId)
      .maybeSingle();
    if (error) {
      if (isSupabaseSchemaCacheMiss(error)) return { row: null, failed: false };
      return { row: null, failed: true };
    }
    return { row: (data as MetaCredentialDbRow | null) ?? null, failed: false };
  } catch {
    return { row: null, failed: true };
  }
}

/**
 * Resolution priority for a flavor:
 *   1. active DB credential (decrypted with AAD meta-credential:<flavor>)
 *   2. META_TOKEN_ENV_BY_FLAVOR entry for the same flavor
 *   3. legacy shared tokens only when META_TOKEN_ENV_BY_FLAVOR is undefined
 * Anything else fails closed with no tokens (never another flavor's token).
 */
export async function loadMetaCredentialState(
  db: SupabaseClient,
  flavor: string,
): Promise<MetaCredentialState> {
  const flavorId = flavor.trim();
  const { row, failed } = await loadDbCredentialRow(db, flavorId);

  if (failed) {
    return {
      flavorId,
      tokens: [],
      source: "db",
      error: "credential_lookup_failed",
    };
  }

  const dbRowExists = row !== null;
  const dbStatus =
    row && String(row.status ?? "active") === "invalid" ? "invalid" : row ? "active" : undefined;

  if (row && dbStatus === "active") {
    if (!hasMetaEncryptionKey()) {
      return {
        flavorId,
        tokens: [],
        source: "db",
        dbRowExists,
        dbStatus,
        error: "encryption_key_missing",
      };
    }
    try {
      const token = unsealMetaToken(String(row.encrypted_token ?? ""), flavorId).trim();
      if (!token) {
        return {
          flavorId,
          tokens: [],
          source: "db",
          dbRowExists,
          dbStatus,
          error: "credential_decrypt_failed",
        };
      }
      return {
        flavorId,
        tokens: [token],
        source: "db",
        dbRowExists,
        dbStatus,
        fingerprint: row.token_fingerprint
          ? String(row.token_fingerprint)
          : fingerprintMetaToken(token),
      };
    } catch {
      return {
        flavorId,
        tokens: [],
        source: "db",
        dbRowExists,
        dbStatus,
        error: "credential_decrypt_failed",
      };
    }
  }

  const envState = resolveEnvState(flavorId);
  return {
    ...envState,
    dbRowExists,
    dbStatus,
    error:
      envState.tokens.length > 0
        ? undefined
        : dbStatus === "invalid"
          ? "credential_invalid"
          : envState.error,
  };
}

function runWithTokens<T>(
  tokens: string[],
  run: () => T,
  runtime?: MetaGraphRuntime,
): T {
  const parent = credentialContext.getStore();
  const resolvedRuntime = runtime ?? parent?.runtime ?? createMetaGraphRuntime();
  const accountTokens = parent?.accountTokens ?? new Map<string, string>();
  return credentialContext.run({ tokens, accountTokens, runtime: resolvedRuntime }, run);
}

/** Env/legacy-only synchronous context (kept for tests and non-DB callers). */
export function withMetaFlavorCredentials<T>(
  flavor: string,
  run: () => T,
  options?: { runtime?: MetaGraphRuntime },
): T {
  const state = resolveEnvState(flavor);
  return runWithTokens(state.tokens, run, options?.runtime);
}

/** DB-aware credential context. Fails closed with an empty token list on any error. */
export async function withMetaFlavorCredentialsAsync<T>(
  db: SupabaseClient,
  flavor: string,
  run: () => Promise<T> | T,
  options?: {
    runtime?: MetaGraphRuntime;
    state?: MetaCredentialState;
    cache?: Map<string, MetaCredentialState>;
  },
): Promise<T> {
  let state = options?.state;
  if (!state && options?.cache?.has(flavor)) {
    state = options.cache.get(flavor);
  }
  if (!state) {
    state = await loadMetaCredentialState(db, flavor);
    options?.cache?.set(flavor, state);
  }
  return runWithTokens(state.tokens, run, options?.runtime);
}

/** Marks the stored DB credential invalid (e.g. Graph error 190). */
export async function markMetaCredentialInvalid(
  db: SupabaseClient,
  flavorId: string,
  errorCode = "190",
): Promise<boolean> {
  try {
    const { error } = await db
      .from("flavor_meta_credentials")
      .update({
        status: "invalid",
        last_error_code: errorCode,
        updated_at: new Date().toISOString(),
      })
      .eq("flavor_id", flavorId)
      .eq("status", "active");
    if (error) {
      if (!isSupabaseSchemaCacheMiss(error)) {
        console.warn("[meta-credentials] could not mark credential invalid");
      }
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function getMetaCredentialContext() {
  return credentialContext.getStore();
}

export function getMetaGraphRuntime(): MetaGraphRuntime | undefined {
  return credentialContext.getStore()?.runtime;
}
