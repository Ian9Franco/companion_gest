type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

/**
 * Ventana fija en memoria (por instancia serverless). Suficiente para frenar intentos automatizados básicos.
 */
export function checkRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number
): { ok: true } | { ok: false; retryAfterSec: number } {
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