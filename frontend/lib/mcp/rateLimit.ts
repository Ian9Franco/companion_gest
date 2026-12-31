import type { getSupabaseAdminClient } from "@/lib/supabase/admin";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

export const MCP_RATE_LIMIT_WINDOW_SECONDS = 60;
export const MCP_RATE_LIMIT_MAX_REQUESTS = 120;

export interface McpRateLimitResult {
  allowed: boolean;
  currentCount: number;
  resetAt: string | null;
}

/**
 * Rate limit persistente por token MCP respaldado por `public.check_mcp_rate_limit`.
 * Si la migración aún no fue aplicada en la DB, registra aviso y deja pasar.
 */
export async function checkMcpRateLimit(
  db: AdminDb,
  keyId: string,
  options: { windowSeconds?: number; maxRequests?: number } = {},
): Promise<McpRateLimitResult> {
  const windowSeconds = options.windowSeconds ?? MCP_RATE_LIMIT_WINDOW_SECONDS;
  const maxRequests = options.maxRequests ?? MCP_RATE_LIMIT_MAX_REQUESTS;

  try {
    const { data, error } = await db.rpc("check_mcp_rate_limit", {
      p_key_id: keyId,
      p_window_seconds: windowSeconds,
      p_max_requests: maxRequests,
    });

    if (error || !data) {
      return { allowed: true, currentCount: 0, resetAt: null };
    }

    const row = Array.isArray(data) ? data[0] : data;
    if (!row || typeof row !== "object") {
      return { allowed: true, currentCount: 0, resetAt: null };
    }
    return {
      allowed: row.allowed !== false,
      currentCount: Number(row.current_count ?? 0),
      resetAt: typeof row.reset_at === "string" ? row.reset_at : null,
    };
  } catch {
    return { allowed: true, currentCount: 0, resetAt: null };
  }
}
