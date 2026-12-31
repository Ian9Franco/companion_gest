import type { getSupabaseAdminClient } from "@/lib/supabase/admin";
import type { McpAuthContext } from "./agentKeys";
import { logMcpAudit } from "./auditLog";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

/**
 * Determina si una invocación MCP es crítica y debe pasar por aprobación humana
 * en Companion Gest antes de ejecutarse.
 */
export function requiresHumanApproval(
  toolName: string,
  args: Record<string, unknown>,
): boolean {
  if (toolName === "delete_resource") return true;
  if (toolName === "create_client") return true;
  if (toolName === "update_client") {
    if (args.memberIds !== undefined) return true;
    if (args.archived === true) return true;
  }
  return false;
}

export function summarizeCriticalAction(
  toolName: string,
  args: Record<string, unknown>,
): string {
  switch (toolName) {
    case "delete_resource":
      return `Eliminar definitivamente recurso (${String(args.resourceId ?? "sin id")})`;
    case "create_client":
      return `Crear cliente nuevo "${String(args.name ?? "Sin nombre")}"`;
    case "update_client": {
      const parts: string[] = [];
      if (args.archived === true) parts.push("archivar cliente");
      if (args.memberIds !== undefined) parts.push("modificar miembros con acceso");
      return `Cambios críticos en cliente (${String(args.clientId ?? "")}): ${parts.join(", ") || "edición"}`;
    }
    default:
      return `Ejecutar ${toolName}`;
  }
}

export async function enqueueHumanApproval(
  db: AdminDb,
  ctx: McpAuthContext,
  toolName: string,
  args: Record<string, unknown>,
): Promise<{
  status: "pending_human_approval";
  approvalId: string;
  toolName: string;
  summary: string;
  expiresAt: string;
  message: string;
}> {
  const summary = summarizeCriticalAction(toolName, args);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  const { data, error } = await db
    .from("mcp_pending_actions")
    .insert({
      flavor_id: ctx.flavorId,
      key_id: ctx.keyId,
      user_id: ctx.userId,
      agent_label: ctx.agentLabel,
      author_badge: ctx.authorBadge,
      tool_name: toolName,
      args,
      summary,
      status: "pending",
      expires_at: expiresAt,
    })
    .select("id, expires_at")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "No se pudo crear la solicitud de aprobación humana.");
  }

  await logMcpAudit(db, ctx, {
    section: "security",
    action: "solicitó aprobación humana",
    target: summary,
    toolName,
    entityType: "mcp_pending_action",
    entityId: String(data.id),
    diff: { status: "pending", toolName },
  });

  return {
    status: "pending_human_approval",
    approvalId: String(data.id),
    toolName,
    summary,
    expiresAt: String(data.expires_at ?? expiresAt),
    message:
      "Acción crítica retenida por seguridad: requiere aprobación humana en Companion Gest (Agentes & Skills → Aprobaciones).",
  };
}
