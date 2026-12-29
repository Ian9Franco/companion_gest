import { AsyncLocalStorage } from "node:async_hooks";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  fingerprintMetaToken,
  hasMetaEncryptionKey,
  unsealMetaToken,
} from "@/lib/meta/credentialCrypto";
import { normalizeActId } from "@/lib/meta/graph";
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

export type MetaCredentialPublicInfo = {
  id: string;
  label: string | null;
  tokenLast4: string | null;
  allowedAccountIds: string[] | null;
};

export type MetaCredentialState = {
  flavorId: string;
  tokens: string[];
  /** Per-token allowlist of normalized `act_...` IDs. `null` or missing means unrestricted. */
  tokenAllowedAccounts?: Map<string, Set<string> | null>;
  /** Credential row IDs keyed by decrypted token (for preferred-token ordering). */
  tokenCredentialIds?: Map<string, string[]>;
  /** Safe non-sensitive metadata for UI token selection. */
  availableCredentials?: MetaCredentialPublicInfo[];
  source: MetaCredentialSource;
  dbRowExists?: boolean;
  dbStatus?: "active" | "invalid";
  fingerprint?: string;
  error?: string;
};

export type MetaCredentialDbRow = {
  id?: string | null;
  label?: string | null;
  encrypted_token?: string | null;
  token_fingerprint?: string | null;
  status?: string | null;
  created_at?: string | null;
  allowed_account_ids?: string[] | null;
};

export function createMetaGraphRuntime(): MetaGraphRuntime {
  return { rateLimited: false, peakUsagePct: 0 };
}

const credentialContext = new AsyncLocalStorage<{
  tokens: string[];
  accountTokens: Map<string, string>;
  tokenAllowedAccounts: Map<string, Set<string> | null>;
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

async function loadDbCredentialRows(
  db: SupabaseClient,
  flavorId: string,
): Promise<{ rows: MetaCredentialDbRow[]; failed: boolean }> {
  try {
    const { data, error } = await db
      .from("flavor_meta_credentials")
      .select(
        "id, label, encrypted_token, token_fingerprint, status, created_at, allowed_account_ids",
      )
      .eq("flavor_id", flavorId)
      .order("created_at", { ascending: true });
    if (error) {
      if (isSupabaseSchemaCacheMiss(error)) {
        // Fallback when allowed_account_ids migration is not yet applied.
        const withoutAllowlist = await db
          .from("flavor_meta_credentials")
          .select("id, label, encrypted_token, token_fingerprint, status, created_at")
          .eq("flavor_id", flavorId)
          .order("created_at", { ascending: true });
        if (!withoutAllowlist.error) {
          return {
            rows: (withoutAllowlist.data ?? []) as MetaCredentialDbRow[],
            failed: false,
          };
        }
        if (!isSupabaseSchemaCacheMiss(withoutAllowlist.error)) {
          return { rows: [], failed: true };
        }

        // Fallback when multi-token migration (id/label) is not yet applied.
        const fallback = await db
          .from("flavor_meta_credentials")
          .select("encrypted_token, token_fingerprint, status")
          .eq("flavor_id", flavorId)
          .maybeSingle();
        if (fallback.error) {
          if (isSupabaseSchemaCacheMiss(fallback.error)) return { rows: [], failed: false };
          return { rows: [], failed: true };
        }
        return {
          rows: fallback.data ? [fallback.data as MetaCredentialDbRow] : [],
          failed: false,
        };
      }
      return { rows: [], failed: true };
    }
    return { rows: (data ?? []) as MetaCredentialDbRow[], failed: false };
  } catch {
    return { rows: [], failed: true };
  }
}

/**
 * Resolution priority for a flavor:
 *   1. active DB credentials (all decrypted with AAD meta-credential:<flavor>, ordered by created_at)
 *   2. META_TOKEN_ENV_BY_FLAVOR entry for the same flavor
 *   3. legacy shared tokens only when META_TOKEN_ENV_BY_FLAVOR is undefined
 * Anything else fails closed with no tokens (never another flavor's token).
 */
export async function loadMetaCredentialState(
  db: SupabaseClient,
  flavor: string,
): Promise<MetaCredentialState> {
  const flavorId = flavor.trim();
  const { rows, failed } = await loadDbCredentialRows(db, flavorId);

  if (failed) {
    return {
      flavorId,
      tokens: [],
      source: "db",
      error: "credential_lookup_failed",
    };
  }

  const dbRowExists = rows.length > 0;
  const activeRows = rows.filter((row) => String(row.status ?? "active") !== "invalid");
  const dbStatus = !dbRowExists ? undefined : activeRows.length > 0 ? "active" : "invalid";

  if (activeRows.length > 0) {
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
    const tokens: string[] = [];
    const seen = new Set<string>();
    const tokenAllowedAccounts = new Map<string, Set<string> | null>();
    const tokenCredentialIds = new Map<string, string[]>();
    const availableCredentials: MetaCredentialPublicInfo[] = [];
    let firstFingerprint: string | undefined;
    for (let idx = 0; idx < activeRows.length; idx++) {
      const row = activeRows[idx]!;
      try {
        const token = unsealMetaToken(String(row.encrypted_token ?? ""), flavorId).trim();
        if (!token) continue;

        const credId = row.id ? String(row.id) : `legacy-${idx}`;
        const rowAllowlistArray = Array.isArray(row.allowed_account_ids)
          ? row.allowed_account_ids
              .map((id) => normalizeActId(String(id ?? "")))
              .filter((id) => /^act_\d+$/.test(id))
          : null;
        const rowAllowlist = rowAllowlistArray ? new Set(rowAllowlistArray) : null;

        availableCredentials.push({
          id: credId,
          label: row.label ? String(row.label) : null,
          tokenLast4: token.slice(-4),
          allowedAccountIds: rowAllowlistArray,
        });

        const existingIds = tokenCredentialIds.get(token) ?? [];
        if (!existingIds.includes(credId)) {
          existingIds.push(credId);
          tokenCredentialIds.set(token, existingIds);
        }

        if (!tokenAllowedAccounts.has(token)) {
          tokenAllowedAccounts.set(token, rowAllowlist);
        } else {
          const prev = tokenAllowedAccounts.get(token);
          if (prev === null || rowAllowlist === null) {
            tokenAllowedAccounts.set(token, null);
          } else if (prev) {
            for (const id of rowAllowlist) prev.add(id);
          }
        }

        if (seen.has(token)) continue;
        seen.add(token);
        tokens.push(token);
        if (!firstFingerprint) {
          firstFingerprint = row.token_fingerprint
            ? String(row.token_fingerprint)
            : fingerprintMetaToken(token);
        }
      } catch {
        // Skip corrupted row and keep trying remaining active tokens.
      }
    }
    if (tokens.length > 0) {
      return {
        flavorId,
        tokens,
        tokenAllowedAccounts,
        tokenCredentialIds,
        availableCredentials,
        source: "db",
        dbRowExists,
        dbStatus: "active",
        fingerprint: firstFingerprint,
      };
    }
    return {
      flavorId,
      tokens: [],
      source: "db",
      dbRowExists,
      dbStatus,
      error: "credential_decrypt_failed",
    };
  }

  const envState = resolveEnvState(flavorId);
  const envAvailable: MetaCredentialPublicInfo[] = envState.tokens.map((t, i) => ({
    id: `env-${i}`,
    label: envState.tokens.length > 1 ? `Token de entorno #${i + 1}` : "Token de entorno",
    tokenLast4: t.slice(-4),
    allowedAccountIds: null,
  }));
  const envTokenIds = new Map<string, string[]>();
  envState.tokens.forEach((t, i) => envTokenIds.set(t, [`env-${i}`]));
  return {
    ...envState,
    tokenCredentialIds: envTokenIds,
    availableCredentials: envAvailable,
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

/**
 * Reorders `state.tokens` so the token matching `preferredCredentialId` is tried first,
 * while keeping remaining active tokens as fallback for shared Business Portfolio accounts.
 */
export function prioritizeCredentialTokens(
  state: MetaCredentialState,
  preferredCredentialId?: string | null,
): string[] {
  const id = preferredCredentialId?.trim();
  if (!id || state.tokens.length <= 1 || !state.tokenCredentialIds) {
    return state.tokens;
  }
  const preferred: string[] = [];
  const rest: string[] = [];
  for (const token of state.tokens) {
    const ids = state.tokenCredentialIds.get(token);
    if (ids?.includes(id)) {
      preferred.push(token);
    } else {
      rest.push(token);
    }
  }
  return preferred.length > 0 ? [...preferred, ...rest] : state.tokens;
}

function runWithTokens<T>(
  tokens: string[],
  run: () => T,
  runtime?: MetaGraphRuntime,
  tokenAllowedAccounts?: Map<string, Set<string> | null>,
): T {
  const parent = credentialContext.getStore();
  const resolvedRuntime = runtime ?? parent?.runtime ?? createMetaGraphRuntime();
  const accountTokens = parent?.accountTokens ?? new Map<string, string>();
  const resolvedAllowlist =
    tokenAllowedAccounts ?? parent?.tokenAllowedAccounts ?? new Map<string, Set<string> | null>();
  return credentialContext.run(
    {
      tokens,
      accountTokens,
      tokenAllowedAccounts: resolvedAllowlist,
      runtime: resolvedRuntime,
    },
    run,
  );
}

/** Env/legacy-only synchronous context (kept for tests and non-DB callers). */
export function withMetaFlavorCredentials<T>(
  flavor: string,
  run: () => T,
  options?: { runtime?: MetaGraphRuntime },
): T {
  const state = resolveEnvState(flavor);
  return runWithTokens(state.tokens, run, options?.runtime, state.tokenAllowedAccounts);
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
    preferredCredentialId?: string | null;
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
  const orderedTokens = prioritizeCredentialTokens(state, options?.preferredCredentialId);
  return runWithTokens(orderedTokens, run, options?.runtime, state.tokenAllowedAccounts);
}

/** Marks stored DB credential(s) invalid (e.g. Graph error 190). */
export async function markMetaCredentialInvalid(
  db: SupabaseClient,
  flavorId: string,
  errorCode = "190",
  tokenFingerprint?: string,
): Promise<boolean> {
  try {
    let query = db
      .from("flavor_meta_credentials")
      .update({
        status: "invalid",
        last_error_code: errorCode,
        updated_at: new Date().toISOString(),
      })
      .eq("flavor_id", flavorId)
      .eq("status", "active");
    if (tokenFingerprint) {
      query = query.eq("token_fingerprint", tokenFingerprint);
    }
    const { error } = await query;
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
