import { NextRequest, NextResponse } from "next/server";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { sanitizeScopes } from "@/lib/mcp/agentKeys";
import { logMcpAudit } from "@/lib/mcp/auditLog";
import { executeMcpTool } from "@/lib/mcp/toolHandlers";

/**
 * Cola de aprobación humana (Human-in-the-Loop) para acciones críticas MCP.
 * Solo accesible con sesión humana autenticada en el navegador (nunca por token MCP).
 */
export async function GET() {
  try {
    const { db, supabase, uid, flavor } = await metaFlavorMemberSession();
    const { data: isAdmin } = await supabase.rpc("is_flavor_admin", { p_flavor: flavor });

    let query = db
      .from("mcp_pending_actions")
      .select(
        "id, key_id, user_id, agent_label, author_badge, tool_name, args, summary, status, created_at, expires_at, decided_at, result",
      )
      .eq("flavor_id", flavor)
      .order("created_at", { ascending: false })
      .limit(40);

    if (!isAdmin) {
      query = query.eq("user_id", uid);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
    return NextResponse.json({
      ok: true,
      isAdmin: Boolean(isAdmin),
      actions: data ?? [],
    });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Error inesperado" },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { db, supabase, uid, flavor } = await metaFlavorMemberSession();
    const { data: isAdmin } = await supabase.rpc("is_flavor_admin", { p_flavor: flavor });
    const body = (await request.json().catch(() => ({}))) as {
      id?: string;
      decision?: "approve" | "reject";
    };

    const id = typeof body.id === "string" ? body.id.trim() : "";
    const decision = body.decision;
    if (!id || (decision !== "approve" && decision !== "reject")) {
      return NextResponse.json({ ok: false, error: "Solicitud inválida." }, { status: 400 });
    }

    const { data: pending, error: loadErr } = await db
      .from("mcp_pending_actions")
      .select("*")
      .eq("id", id)
      .eq("flavor_id", flavor)
      .maybeSingle();

    if (loadErr || !pending) {
      return NextResponse.json({ ok: false, error: "Solicitud no encontrada." }, { status: 404 });
    }
    if (pending.status !== "pending") {
      return NextResponse.json(
        { ok: false, error: "Esta solicitud ya fue resuelta." },
        { status: 409 },
      );
    }
    if (pending.expires_at && Date.parse(String(pending.expires_at)) <= Date.now()) {
      await db
        .from("mcp_pending_actions")
        .update({ status: "expired" })
        .eq("id", id);
      return NextResponse.json({ ok: false, error: "La solicitud expiró." }, { status: 410 });
    }

    if (!isAdmin && pending.user_id !== uid) {
      return NextResponse.json({ ok: false, error: "Sin permisos para decidir." }, { status: 403 });
    }

    const nowIso = new Date().toISOString();
    const { data: keyRow } = await db
      .from("agent_api_keys")
      .select("owner_name, agent_label, scopes")
      .eq("id", String(pending.key_id))
      .maybeSingle();

    const ctx = {
      keyId: String(pending.key_id),
      userId: String(pending.user_id),
      ownerName: String(keyRow?.owner_name ?? "Equipo"),
      flavorId: flavor,
      agentLabel: String(pending.agent_label ?? keyRow?.agent_label ?? "Agente"),
      scopes: sanitizeScopes(keyRow?.scopes),
      isFlavorAdmin: Boolean(isAdmin),
      humanApproved: true,
      authorBadge: `${String(pending.author_badge ?? "Agente")} · Aprobado por humano`,
    };

    if (decision === "reject") {
      await db
        .from("mcp_pending_actions")
        .update({ status: "rejected", decided_by: uid, decided_at: nowIso })
        .eq("id", id);
      await logMcpAudit(db, ctx, {
        section: "security",
        action: "rechazó acción crítica",
        target: String(pending.summary ?? pending.tool_name),
        toolName: String(pending.tool_name),
        entityType: "mcp_pending_action",
        entityId: id,
        diff: { decision: "rejected" },
      });
      return NextResponse.json({ ok: true, status: "rejected" });
    }

    // Solo admin puede aprobar creación de clientes o cambio de miembros.
    if (pending.tool_name === "create_client" && !isAdmin) {
      return NextResponse.json(
        { ok: false, error: "Solo un administrador puede aprobar crear clientes." },
        { status: 403 },
      );
    }

    const toolArgs =
      pending.args && typeof pending.args === "object"
        ? (pending.args as Record<string, unknown>)
        : {};
    const execResult = await executeMcpTool(db, ctx, String(pending.tool_name), toolArgs);

    await db
      .from("mcp_pending_actions")
      .update({
        status: execResult.ok ? "approved" : "rejected",
        decided_by: uid,
        decided_at: nowIso,
        result: execResult,
      })
      .eq("id", id);

    if (!execResult.ok) {
      return NextResponse.json({ ok: false, error: execResult.error }, { status: 422 });
    }

    return NextResponse.json({ ok: true, status: "approved", result: execResult.data });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ ok: false, error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "Error inesperado" },
      { status: 500 },
    );
  }
}
