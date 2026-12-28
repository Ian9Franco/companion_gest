import type { SupabaseClient } from "@supabase/supabase-js";
import { DriveError } from "@/lib/drive/server";
import {
  assertMetaNotRateLimited,
  recordMetaAttempt,
  recordMetaRateLimit,
} from "@/lib/meta/circuitBreaker";
import { getMetaApiVersion } from "@/lib/meta/config";
import { createMetaGraphRuntime } from "@/lib/meta/credentials";
import {
  graphFetchAllPages,
  graphFetchObject,
  MetaApiError,
  normalizeActId,
  type MetaAdAccountRow,
} from "@/lib/meta/graph";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";
import {
  formatMetaErrorMessage,
  isMetaRateLimitError,
  isMetaTokenExpiredError,
} from "@/lib/meta/tokens";

export const CREDENTIAL_TEST_WINDOW_MS = 10 * 60 * 1000;
export const CREDENTIAL_TEST_MAX_PER_WINDOW = 5;
export const CREDENTIAL_TEST_MIN_GAP_MS = 30 * 1000;

const GRAPH = "https://graph.facebook.com";

export function validateMetaTokenFormat(raw: unknown): string {
  if (typeof raw !== "string") {
    throw new DriveError("Pegá un token válido de Meta.", 400);
  }
  const token = raw.trim();
  if (token.length < 20 || /\s/.test(token)) {
    throw new DriveError(
      "El formato del token no es válido (mínimo 20 caracteres, sin espacios).",
      400,
    );
  }
  return token;
}

export function evaluateCredentialTestRateLimit(
  recentAttemptIsoTimestamps: string[],
  nowMs = Date.now(),
): { allowed: boolean; retryAfterSec: number; reason?: string } {
  const validMs = recentAttemptIsoTimestamps
    .map((ts) => Date.parse(ts))
    .filter((ms) => !Number.isNaN(ms) && ms <= nowMs)
    .sort((a, b) => b - a);

  if (validMs.length > 0) {
    const gapMs = nowMs - validMs[0]!;
    if (gapMs < CREDENTIAL_TEST_MIN_GAP_MS) {
      const retryAfterSec = Math.max(1, Math.ceil((CREDENTIAL_TEST_MIN_GAP_MS - gapMs) / 1000));
      return {
        allowed: false,
        retryAfterSec,
        reason: `Esperá ${retryAfterSec}s antes de volver a probar la conexión.`,
      };
    }
  }

  const inWindow = validMs.filter((ms) => nowMs - ms < CREDENTIAL_TEST_WINDOW_MS);
  if (inWindow.length >= CREDENTIAL_TEST_MAX_PER_WINDOW) {
    const oldestInWindow = inWindow[inWindow.length - 1]!;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((CREDENTIAL_TEST_WINDOW_MS - (nowMs - oldestInWindow)) / 1000),
    );
    return {
      allowed: false,
      retryAfterSec,
      reason: `Límite de 5 pruebas cada 10 minutos alcanzado. Reintentá en ${Math.ceil(retryAfterSec / 60)} min.`,
    };
  }

  return { allowed: true, retryAfterSec: 0 };
}

export async function enforceAndRecordCredentialTestLimit(
  db: SupabaseClient,
  flavorId: string,
): Promise<void> {
  const nowMs = Date.now();
  const windowStartIso = new Date(nowMs - CREDENTIAL_TEST_WINDOW_MS).toISOString();

  const { data, error } = await db
    .from("flavor_meta_credential_tests")
    .select("attempted_at")
    .eq("flavor_id", flavorId)
    .gte("attempted_at", windowStartIso)
    .order("attempted_at", { ascending: false })
    .limit(CREDENTIAL_TEST_MAX_PER_WINDOW + 1);

  if (error) {
    if (isSupabaseSchemaCacheMiss(error)) return;
    throw error;
  }

  const timestamps = (data ?? []).map((r) => String((r as { attempted_at: string }).attempted_at));
  const check = evaluateCredentialTestRateLimit(timestamps, nowMs);
  if (!check.allowed) {
    throw new DriveError(check.reason ?? "Demasiados intentos.", 429);
  }

  const { error: insertErr } = await db
    .from("flavor_meta_credential_tests")
    .insert({ flavor_id: flavorId, attempted_at: new Date(nowMs).toISOString() });

  if (insertErr && !isSupabaseSchemaCacheMiss(insertErr)) {
    throw insertErr;
  }
}

type DebugTokenResponse = {
  data?: {
    is_valid?: boolean;
    scopes?: string[];
    expires_at?: number;
    app_id?: string;
  };
};

async function verifyReadOnlyScopesIfConfigured(
  token: string,
  runtime: ReturnType<typeof createMetaGraphRuntime>,
): Promise<string[] | null> {
  const appId = process.env.META_APP_ID?.trim();
  const appSecret = process.env.META_APP_SECRET?.trim();
  if (!appId || !appSecret) return null;

  const version = getMetaApiVersion();
  const url = `${GRAPH}/${version}/debug_token?input_token=${encodeURIComponent(token)}`;
  const body = await graphFetchObject<DebugTokenResponse>(url, {
    token: `${appId}|${appSecret}`,
    runtime,
  });

  if (body.data?.is_valid === false) {
    throw new DriveError("El token de Meta no es válido según /debug_token.", 400);
  }

  const scopes = Array.isArray(body.data?.scopes) ? body.data!.scopes! : [];
  if (scopes.includes("ads_management")) {
    throw new DriveError(
      "Por seguridad, no se aceptan tokens con permiso ads_management. Generá un System User solo con ads_read.",
      400,
    );
  }
  if (!scopes.includes("ads_read")) {
    throw new DriveError(
      "El token no tiene el permiso requerido ads_read.",
      400,
    );
  }
  return scopes;
}

export async function validateMetaTokenAgainstGraph(
  db: SupabaseClient,
  flavorId: string,
  token: string,
): Promise<{ accounts: MetaAdAccountRow[]; scopes: string[] | null }> {
  await assertMetaNotRateLimited(db, flavorId);

  const runtime = createMetaGraphRuntime();
  const version = getMetaApiVersion();
  const url = new URL(`${GRAPH}/${version}/me/adaccounts`);
  url.searchParams.set("fields", "id,name,account_id,currency,account_status");
  url.searchParams.set("limit", "50");

  try {
    const rawAccounts = await graphFetchAllPages<MetaAdAccountRow>(url.toString(), {
      token,
      runtime,
    });
    const scopes = await verifyReadOnlyScopesIfConfigured(token, runtime);

    if (runtime.rateLimited) {
      await recordMetaRateLimit(db, flavorId, {
        regainSeconds: runtime.regainAfterSec,
        peakPct: runtime.peakUsagePct,
        errorCode: 17,
      });
    } else {
      await recordMetaAttempt(db, flavorId, {
        errorCode: null,
        peakPct: runtime.peakUsagePct || null,
      });
    }

    const byId = new Map<string, MetaAdAccountRow>();
    for (const row of rawAccounts) {
      const id = normalizeActId(row.id);
      if (!byId.has(id)) byId.set(id, { ...row, id });
    }
    const accounts = [...byId.values()].sort((a, b) =>
      (a.name || a.id).localeCompare(b.name || b.id, "es"),
    );

    return { accounts, scopes };
  } catch (e) {
    if (e instanceof DriveError) throw e;
    if (e instanceof MetaApiError) {
      if (
        e.rateLimited ||
        isMetaRateLimitError(e.code, e.message, e.status) ||
        runtime.rateLimited
      ) {
        await recordMetaRateLimit(db, flavorId, {
          regainSeconds: runtime.regainAfterSec,
          peakPct: runtime.peakUsagePct,
          errorCode: e.code ?? 17,
        }).catch(() => {});
        throw new DriveError(formatMetaErrorMessage(e), 429);
      }
      if (isMetaTokenExpiredError(e.code)) {
        await recordMetaAttempt(db, flavorId, { errorCode: 190 }).catch(() => {});
        throw new DriveError("El token fue rechazado o venció (código 190).", 400);
      }
      throw new DriveError(formatMetaErrorMessage(e), 400);
    }
    throw e;
  }
}
