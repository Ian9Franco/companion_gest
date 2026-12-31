import { NextRequest, NextResponse } from "next/server";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";

/** Permite a los humanos auditar bajo demanda el canal oculto de coordinación entre agentes MCP. */
export async function GET(request: NextRequest) {
  try {
    const { db, flavor } = await metaFlavorMemberSession();
    const status = request.nextUrl.searchParams.get("status");
    const kind = request.nextUrl.searchParams.get("kind");

    let query = db
      .from("agent_workspace_messages")
      .select(
        "id, client_id, from_agent_badge, to_agent_label, kind, status, body, created_at, resolved_at",
      )
      .eq("flavor_id", flavor)
      .order("created_at", { ascending: false })
      .limit(80);

    if (status === "open" || status === "done") query = query.eq("status", status);
    if (kind === "chat" || kind === "handoff" || kind === "status") {
      query = query.eq("kind", kind);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, flavor, messages: data ?? [] });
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

/** Permite marcar como resuelto o reabrir un mensaje/handoff del canal de agentes. */
export async function PATCH(request: NextRequest) {
  try {
    const { db, flavor } = await metaFlavorMemberSession();
    const body = (await request.json().catch(() => ({}))) as {
      id?: string;
      status?: string;
    };
    const id = typeof body.id === "string" ? body.id.trim() : "";
    const status = body.status === "done" ? "done" : body.status === "open" ? "open" : null;
    if (!id || !status) {
      return NextResponse.json({ ok: false, error: "Falta id o status válido." }, { status: 400 });
    }

    const { error } = await db
      .from("agent_workspace_messages")
      .update({
        status,
        resolved_at: status === "done" ? new Date().toISOString() : null,
      })
      .eq("id", id)
      .eq("flavor_id", flavor);

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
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
