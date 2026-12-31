import type { getSupabaseAdminClient } from "@/lib/supabase/admin";
import type { McpAuthContext } from "./agentKeys";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

export interface McpAuditEvent {
  section: string;
  action: string;
  target: string;
  toolName: string;
  entityType: string;
  entityId?: string | null;
  diff?: Record<string, unknown> | null;
}

/**
 * Registra cada escritura realizada vía MCP en `public.audit_log`, incluyendo
 * agente, `keyId`, usuario, tool, entidad y diff resumido.
 */
export async function logMcpAudit(
  db: AdminDb,
  ctx: McpAuthContext,
  event: McpAuditEvent,
): Promise<void> {
  const payload = {
    via: "mcp",
    agent: ctx.agentLabel,
    keyId: ctx.keyId,
    userId: ctx.userId,
    tool: event.toolName,
    entityType: event.entityType,
    entityId: event.entityId ?? null,
    ...(event.diff ? { diff: event.diff } : {}),
  };

  let detail = "";
  try {
    detail = JSON.stringify(payload).slice(0, 4000);
  } catch {
    detail = `via=mcp tool=${event.toolName} entity=${event.entityType}`;
  }

  try {
    const { error } = await db.from("audit_log").insert({
      flavor_id: ctx.flavorId,
      actor_name: ctx.authorBadge,
      section: event.section,
      action: event.action,
      target: event.target.slice(0, 200),
      detail,
    });
    if (error) {
      console.warn("[mcp/auditLog] insert failed:", error.message);
    }
  } catch (err) {
    console.warn("[mcp/auditLog] insert threw:", err instanceof Error ? err.message : String(err));
  }
}
