import { NextRequest, NextResponse } from "next/server";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import {
  computeExpiryIso,
  generateAgentToken,
  normalizeExpiryDays,
  sanitizeScopes,
} from "@/lib/mcp/agentKeys";

/** Lista las API keys MCP propias del usuario autenticado (sin exponer hashes ni tokens crudos). */
export async function GET() {
  try {
    const { db, uid, flavor } = await metaFlavorMemberSession();
    const { data, error } = await db
      .from("agent_api_keys")
      .select(
        "id, agent_label, owner_name, token_prefix, scopes, enabled, last_used_at, expires_at, revoked_at, created_at",
      )
      .eq("user_id", uid)
      .eq("flavor_id", flavor)
      .order("created_at", { ascending: false });

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, flavor, keys: data ?? [] });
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

/** Genera una API key MCP nueva ligada al usuario + flavor actual. Devuelve el token crudo UNA sola vez. */
export async function POST(request: NextRequest) {
  try {
    const { db, uid, flavor } = await metaFlavorMemberSession();
    const body = (await request.json().catch(() => ({}))) as {
      agentLabel?: string;
      scopes?: unknown;
      expiresInDays?: unknown;
    };
    const agentLabel =
      typeof body.agentLabel === "string" ? body.agentLabel.trim().slice(0, 60) : "";
    if (!agentLabel) {
      return NextResponse.json(
        { ok: false, error: "Ingresá un nombre para el agente (ej. Antigravity, Cursor, Grok)." },
        { status: 400 },
      );
    }

    const { data: profile } = await db
      .from("profiles")
      .select("display_name, username, email")
      .eq("id", uid)
      .maybeSingle();

    const ownerName =
      String(profile?.display_name ?? "").trim() ||
      String(profile?.username ?? "").trim() ||
      String(profile?.email ?? "").split("@")[0] ||
      "Usuario";

    const scopes = sanitizeScopes(body.scopes);
    const expiresInDays = normalizeExpiryDays(body.expiresInDays);
    const expiresAt = computeExpiryIso(expiresInDays);
    const { rawToken, tokenHash, tokenPrefix } = generateAgentToken();

    const { data, error } = await db
      .from("agent_api_keys")
      .insert({
        flavor_id: flavor,
        user_id: uid,
        owner_name: ownerName,
        agent_label: agentLabel,
        token_hash: tokenHash,
        token_prefix: tokenPrefix,
        scopes,
        expires_at: expiresAt,
        enabled: true,
      })
      .select("id, agent_label, owner_name, token_prefix, scopes, expires_at, created_at")
      .single();

    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      token: rawToken,
      key: data,
      warning: "Guardá este token ahora: por seguridad no se volverá a mostrar.",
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

/** Rota una API key MCP propia: revoca la anterior y crea una nueva con los mismos scopes. */
export async function PATCH(request: NextRequest) {
  try {
    const { db, uid, flavor } = await metaFlavorMemberSession();
    const body = (await request.json().catch(() => ({}))) as {
      id?: string;
      expiresInDays?: unknown;
    };
    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!id) {
      return NextResponse.json({ ok: false, error: "Falta el id del token." }, { status: 400 });
    }

    const { data: existing, error: fetchErr } = await db
      .from("agent_api_keys")
      .select("id, agent_label, owner_name, token_prefix, scopes")
      .eq("id", id)
      .eq("user_id", uid)
      .eq("flavor_id", flavor)
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ ok: false, error: "Token no encontrado." }, { status: 404 });
    }

    const nowIso = new Date().toISOString();
    await db
      .from("agent_api_keys")
      .update({ enabled: false, revoked_at: nowIso })
      .eq("id", id)
      .eq("user_id", uid)
      .eq("flavor_id", flavor);

    const scopes = sanitizeScopes(existing.scopes);
    const expiresInDays = normalizeExpiryDays(body.expiresInDays);
    const expiresAt = computeExpiryIso(expiresInDays);
    const { rawToken, tokenHash, tokenPrefix } = generateAgentToken();

    const { data: created, error: insertErr } = await db
      .from("agent_api_keys")
      .insert({
        flavor_id: flavor,
        user_id: uid,
        owner_name: existing.owner_name,
        agent_label: existing.agent_label,
        token_hash: tokenHash,
        token_prefix: tokenPrefix,
        scopes,
        expires_at: expiresAt,
        enabled: true,
      })
      .select("id, agent_label, owner_name, token_prefix, scopes, expires_at, created_at")
      .single();

    if (insertErr) {
      return NextResponse.json({ ok: false, error: insertErr.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      rotatedFromId: id,
      rotatedFromPrefix: existing.token_prefix,
      token: rawToken,
      key: created,
      warning: "Token renovado. El anterior quedó revocado automáticamente.",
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

/** Revoca una API key MCP propia del usuario autenticado. */
export async function DELETE(request: NextRequest) {
  try {
    const { db, uid, flavor } = await metaFlavorMemberSession();
    const id = request.nextUrl.searchParams.get("id")?.trim() ?? "";
    if (!id) {
      return NextResponse.json({ ok: false, error: "Falta el id del token." }, { status: 400 });
    }

    const { error } = await db
      .from("agent_api_keys")
      .update({ enabled: false, revoked_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", uid)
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
