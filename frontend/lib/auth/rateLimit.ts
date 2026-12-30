import type { SupabaseClient } from "@supabase/supabase-js";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export type RateLimitResult =
  | { ok: true }
  | { ok: false; retryAfterSec: number };

/**
 * Ventana fija en memoria (por instancia serverless). Suficiente para frenar intentos automatizados básicos.
 */
export function checkRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const existing = buckets.get(key);
  if (!existing || now >= existing.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }
  if (existing.count >= maxAttempts) {
    return {
      ok: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  existing.count += 1;
  return { ok: true };
}

/**
 * Rate limit persistente respaldado por `public.check_rate_limit` en Supabase.
 * Si la RPC no está disponible o devuelve error, cae al fallback en memoria solo para no abrir la puerta.
 */
export async function checkPersistentRateLimit(
  admin: SupabaseClient,
  key: string,
  maxAttempts: number,
  windowMs: number
): Promise<RateLimitResult> {
  const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));
  const { data, error } = await admin.rpc("check_rate_limit", {
    p_key: key,
    p_max_attempts: maxAttempts,
    p_window_seconds: windowSeconds,
  });

  if (error || !data || typeof data !== "object") {
    return checkRateLimit(key, maxAttempts, windowMs);
  }

  const row = data as { ok?: boolean; retry_after_sec?: number };
  if (row.ok === false) {
    return {
      ok: false,
      retryAfterSec: Math.max(1, Number(row.retry_after_sec ?? 60)),
    };
  }

  return { ok: true };
}
