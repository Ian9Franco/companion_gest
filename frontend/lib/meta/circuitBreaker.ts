import type { SupabaseClient } from "@supabase/supabase-js";
import { DriveError } from "@/lib/drive/server";
import { META_USAGE_MIN_COOLDOWN_SEC } from "@/lib/meta/metaUsage";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";

export type MetaCircuitBreakerState = {
  active: boolean;
  rateLimitedUntil: string | null;
  remainingSec: number;
  message: string | null;
};

export function evaluateRateLimitUntil(
  rateLimitedUntil: string | null | undefined,
  nowMs = Date.now(),
): MetaCircuitBreakerState {
  if (!rateLimitedUntil) {
    return { active: false, rateLimitedUntil: null, remainingSec: 0, message: null };
  }
  const untilMs = Date.parse(rateLimitedUntil);
  if (Number.isNaN(untilMs) || untilMs <= nowMs) {
    return { active: false, rateLimitedUntil: null, remainingSec: 0, message: null };
  }
  const remainingSec = Math.max(1, Math.ceil((untilMs - nowMs) / 1000));
  const mins = Math.ceil(remainingSec / 60);
  const label = remainingSec >= 90 ? `${mins} min` : `${remainingSec}s`;
  return {
    active: true,
    rateLimitedUntil,
    remainingSec,
    message: `Límite de Meta activo para esta agencia. Reintentá en ${label}.`,
  };
}

export async function getMetaCircuitBreakerState(
  db: SupabaseClient,
  flavorId: string,
  nowMs = Date.now(),
): Promise<MetaCircuitBreakerState> {
  const { data, error } = await db
    .from("meta_sync_status")
    .select("rate_limited_until")
    .eq("flavor_id", flavorId)
    .maybeSingle();

  if (error) {
    if (isSupabaseSchemaCacheMiss(error)) {
      return { active: false, rateLimitedUntil: null, remainingSec: 0, message: null };
    }
    throw error;
  }

  return evaluateRateLimitUntil(
    (data as { rate_limited_until?: string | null } | null)?.rate_limited_until,
    nowMs,
  );
}

/** Throws HTTP 429 DriveError if the flavor is currently in a DB-persisted rate-limit window. */
export async function assertMetaNotRateLimited(
  db: SupabaseClient,
  flavorId: string,
  nowMs = Date.now(),
): Promise<void> {
  const state = await getMetaCircuitBreakerState(db, flavorId, nowMs);
  if (state.active) {
    throw new DriveError(state.message ?? "Límite de Meta activo.", 429);
  }
}

export async function recordMetaRateLimit(
  db: SupabaseClient,
  flavorId: string,
  opts: {
    regainSeconds?: number | null;
    peakPct?: number | null;
    errorCode?: number | string | null;
  } = {},
): Promise<string | null> {
  const nowMs = Date.now();
  const cooldownSec = Math.max(
    META_USAGE_MIN_COOLDOWN_SEC,
    Math.round(opts.regainSeconds ?? 0),
  );
  const rateLimitedUntil = new Date(nowMs + cooldownSec * 1000).toISOString();
  const nowIso = new Date(nowMs).toISOString();
  const numericCode =
    opts.errorCode != null && Number.isFinite(Number(opts.errorCode))
      ? Math.trunc(Number(opts.errorCode))
      : null;

  const { error } = await db
    .from("meta_sync_status")
    .upsert(
      {
        flavor_id: flavorId,
        rate_limited_until: rateLimitedUntil,
        usage_peak_pct:
          opts.peakPct != null && Number.isFinite(opts.peakPct)
            ? Math.min(100, Math.max(0, Math.round(opts.peakPct)))
            : null,
        last_attempt_at: nowIso,
        last_error_code: numericCode,
        updated_at: nowIso,
      },
      { onConflict: "flavor_id" },
    );

  if (error && !isSupabaseSchemaCacheMiss(error)) {
    throw error;
  }
  return rateLimitedUntil;
}

export async function recordMetaAttempt(
  db: SupabaseClient,
  flavorId: string,
  opts: {
    errorCode?: number | string | null;
    peakPct?: number | null;
  } = {},
): Promise<void> {
  const nowIso = new Date().toISOString();
  const numericCode =
    opts.errorCode != null && Number.isFinite(Number(opts.errorCode))
      ? Math.trunc(Number(opts.errorCode))
      : null;

  const patch: Record<string, unknown> = {
    flavor_id: flavorId,
    last_attempt_at: nowIso,
    updated_at: nowIso,
  };
  if (opts.errorCode !== undefined) patch.last_error_code = numericCode;
  if (opts.peakPct != null && Number.isFinite(opts.peakPct)) {
    patch.usage_peak_pct = Math.min(100, Math.max(0, Math.round(opts.peakPct)));
  }

  const { error } = await db
    .from("meta_sync_status")
    .upsert(patch, { onConflict: "flavor_id" });

  if (error && !isSupabaseSchemaCacheMiss(error)) {
    throw error;
  }
}

export async function touchClientLinkAttempt(
  db: SupabaseClient,
  linkId: string,
  extraFields: Record<string, unknown> = {},
): Promise<void> {
  const nowIso = new Date().toISOString();
  const res =
    (await db
      .from("client_ad_account_links")
      .update({
        last_attempt_at: nowIso,
        updated_at: nowIso,
        ...extraFields,
      })
      .eq("id", linkId)) ?? {};

  const error = (res as { error?: unknown }).error;
  if (error && isSupabaseSchemaCacheMiss(error)) {
    const fallbackRes =
      (await db
        .from("client_ad_account_links")
        .update({
          updated_at: nowIso,
          ...extraFields,
        })
        .eq("id", linkId)) ?? {};
    const fallbackErr = (fallbackRes as { error?: unknown }).error;
    if (fallbackErr) throw fallbackErr;
    return;
  }
  if (error) throw error;
}
