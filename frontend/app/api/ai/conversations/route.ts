import { NextRequest, NextResponse } from "next/server";
import { ensure } from "@/lib/drive/server";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  try {
    const { flavor, uid } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const { data, error } = await db
      .from("client_ai_conversations")
      .select(
        "id, client_id, client_name, preset, preset_label, provider, model_id, title, messages, created_at, updated_at",
      )
      .eq("flavor_id", flavor)
      .eq("owner_user_id", uid)
      .order("updated_at", { ascending: false })
      .limit(40);

    if (error) {
      if (isSupabaseSchemaCacheMiss(error)) {
        return NextResponse.json({ ok: true, migrationPending: true, conversations: [] });
      }
      throw error;
    }

    return NextResponse.json({ ok: true, conversations: data ?? [] });
  } catch (err) {
    if (err instanceof DriveError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    return NextResponse.json({ ok: false, error: "Error leyendo historial de chats IA." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { flavor, uid } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const body = (await request.json().catch(() => ({}))) as {
      id?: string | null;
      clientId?: string;
      clientName?: string;
      preset?: string;
      presetLabel?: string;
      provider?: string;
      modelId?: string;
      title?: string;
      messages?: unknown;
    };

    const clientId = typeof body.clientId === "string" ? body.clientId.trim() : "";
    const clientName = typeof body.clientName === "string" ? body.clientName.trim() : "Cliente";
    if (!clientId) {
      return NextResponse.json({ ok: false, error: "Falta clientId." }, { status: 400 });
    }

    const now = new Date().toISOString();
    const payload = {
      flavor_id: flavor,
      owner_user_id: uid,
      client_id: clientId,
      client_name: clientName.slice(0, 120),
      preset: typeof body.preset === "string" ? body.preset.slice(0, 64) : "custom",
      preset_label: typeof body.presetLabel === "string" ? body.presetLabel.slice(0, 64) : "Análisis",
      provider: typeof body.provider === "string" ? body.provider.slice(0, 32) : "gemini",
      model_id: typeof body.modelId === "string" ? body.modelId.slice(0, 120) : "gemini-3.5-flash-lite",
      title: typeof body.title === "string" && body.title.trim() ? body.title.trim().slice(0, 120) : `${clientName} · IA`,
      messages: Array.isArray(body.messages) ? body.messages.slice(-40) : [],
      updated_at: now,
    };

    const existingId = typeof body.id === "string" && body.id.trim() ? body.id.trim() : null;
    if (existingId) {
      const { data, error } = await db
        .from("client_ai_conversations")
        .update(payload)
        .eq("id", existingId)
        .eq("flavor_id", flavor)
        .eq("owner_user_id", uid)
        .select("id")
        .maybeSingle();

      if (error) {
        if (isSupabaseSchemaCacheMiss(error)) return NextResponse.json({ ok: true, id: null, migrationPending: true });
        throw error;
      }
      if (data?.id) return NextResponse.json({ ok: true, id: String(data.id) });
    }

    const { data, error } = await db
      .from("client_ai_conversations")
      .insert(payload)
      .select("id")
      .single();

    if (error) {
      if (isSupabaseSchemaCacheMiss(error)) return NextResponse.json({ ok: true, id: null, migrationPending: true });
      throw error;
    }

    return NextResponse.json({ ok: true, id: String(data.id) });
  } catch (err) {
    if (err instanceof DriveError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    return NextResponse.json({ ok: false, error: "Error guardando chat IA." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { flavor, uid } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const id = request.nextUrl.searchParams.get("id")?.trim();
    if (!id) return NextResponse.json({ ok: false, error: "Falta ?id=..." }, { status: 400 });

    const { error } = await db
      .from("client_ai_conversations")
      .delete()
      .eq("id", id)
      .eq("flavor_id", flavor)
      .eq("owner_user_id", uid);

    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof DriveError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    return NextResponse.json({ ok: false, error: "Error eliminando chat IA." }, { status: 500 });
  }
}
