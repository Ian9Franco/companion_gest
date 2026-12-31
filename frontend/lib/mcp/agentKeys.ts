import { createHash, randomBytes } from "node:crypto";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

export const ALL_MCP_SCOPES = [
  "clients:read",
  "clients:write",
  "tasks:read",
  "tasks:write",
  "planner:read",
  "planner:write",
  "resources:read",
  "resources:write",
] as const;

export type McpScope = (typeof ALL_MCP_SCOPES)[number];

export const ALLOWED_EXPIRY_DAYS = [7, 30, 90] as const;
export type McpExpiryDays = (typeof ALLOWED_EXPIRY_DAYS)[number];

export function normalizeExpiryDays(raw: unknown): McpExpiryDays {
  const n = Number(raw);
  if (n === 7 || n === 30 || n === 90) return n;
  return 30;
}

export function computeExpiryIso(days: unknown, nowMs: number = Date.now()): string {
  const d = normalizeExpiryDays(days);
  return new Date(nowMs + d * 24 * 60 * 60 * 1000).toISOString();
}

export function isTokenExpired(expiresAt: string | null | undefined, nowMs: number = Date.now()): boolean {
  if (!expiresAt) return false;
  const ts = Date.parse(expiresAt);
  return Number.isFinite(ts) && ts <= nowMs;
}

export interface McpAuthContext {
  keyId: string;
  userId: string;
  ownerName: string;
  flavorId: string;
  agentLabel: string;
  scopes: McpScope[];
  /** True si el dueño del token es admin activo (`user_flavors.role = 'admin'`) del flavor. */
  isFlavorAdmin: boolean;
  /** Fecha ISO de vencimiento del token (si aplica). */
  expiresAt?: string | null;
  /** True únicamente cuando un humano aprobó explícitamente una acción en la UI. */
  humanApproved?: boolean;
  /** Atribución legible que se estampa en notas, historial Git y recursos creados vía MCP. */
  authorBadge: string;
}

const VALID_SCOPE_SET = new Set<string>(ALL_MCP_SCOPES);

export function sanitizeScopes(input: unknown): McpScope[] {
  if (!Array.isArray(input) || input.length === 0) {
    return [...ALL_MCP_SCOPES];
  }
  const filtered = input.filter(
    (s): s is McpScope => typeof s === "string" && VALID_SCOPE_SET.has(s),
  );
  return filtered.length > 0 ? Array.from(new Set(filtered)) : [...ALL_MCP_SCOPES];
}

export function hashAgentToken(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export function generateAgentToken(): {
  rawToken: string;
  tokenHash: string;
  tokenPrefix: string;
} {
  const secret = randomBytes(28).toString("base64url");
  const rawToken = `cgm_${secret}`;
  return {
    rawToken,
    tokenHash: hashAgentToken(rawToken),
    tokenPrefix: `${rawToken.slice(0, 10)}…`,
  };
}

export function extractBearerToken(authorizationHeader: string | null): string | null {
  if (!authorizationHeader) return null;
  const match = authorizationHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  if (!token || !token.startsWith("cgm_")) return null;
  return token;
}

export function hasMcpScope(ctx: McpAuthContext, required: McpScope): boolean {
  return ctx.scopes.includes(required);
}

/**
 * Autentica un token `cgm_...` contra `public.agent_api_keys` (solo hash SHA-256).
 * Además exige que el dueño siga en `user_flavors` del flavor del token y que su
 * perfil en `profiles` siga en `approval_status === 'approved'`.
 */
export async function authenticateMcpToken(
  db: AdminDb,
  rawToken: string | null,
): Promise<McpAuthContext | null> {
  if (!rawToken) return null;
  const tokenHash = hashAgentToken(rawToken);

  const { data, error } = await db
    .from("agent_api_keys")
    .select("id, user_id, owner_name, flavor_id, agent_label, scopes, enabled, revoked_at, expires_at")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (error || !data || !data.enabled || data.revoked_at) {
    return null;
  }

  // Auto-revocación si el token venció.
  const expiresAt = typeof data.expires_at === "string" ? data.expires_at : null;
  if (isTokenExpired(expiresAt)) {
    await db
      .from("agent_api_keys")
      .update({ enabled: false, revoked_at: new Date().toISOString() })
      .eq("id", String(data.id));
    return null;
  }

  const userId = String(data.user_id);
  const flavorId = String(data.flavor_id);

  // Verificar membresía activa en el flavor del token y aprobación del perfil.
  const [membershipRes, profileRes] = await Promise.all([
    db
      .from("user_flavors")
      .select("role")
      .eq("user_id", userId)
      .eq("flavor_id", flavorId)
      .maybeSingle(),
    db
      .from("profiles")
      .select("approval_status")
      .eq("id", userId)
      .maybeSingle(),
  ]);

  if (membershipRes.error || !membershipRes.data) {
    return null;
  }
  if (profileRes.error || profileRes.data?.approval_status !== "approved") {
    return null;
  }

  const isFlavorAdmin = membershipRes.data.role === "admin";
  const ownerName = String(data.owner_name ?? "").trim() || "Equipo";
  const agentLabel = String(data.agent_label ?? "").trim() || "Agente";
  const scopes = sanitizeScopes(data.scopes);

  // En supabase-js el query builder es lazy (thenable): sin `await` nunca dispara el HTTP
  // y en serverless una promesa suelta puede cortarse antes de persistir `last_used_at`.
  try {
    await db
      .from("agent_api_keys")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", String(data.id));
  } catch {
    // No crítico: no debe bloquear la autenticación si falla la telemetría de uso.
  }

  return {
    keyId: String(data.id),
    userId,
    ownerName,
    flavorId,
    agentLabel,
    scopes,
    isFlavorAdmin,
    expiresAt,
    authorBadge: `${ownerName} · Agente (${agentLabel})`,
  };
}
