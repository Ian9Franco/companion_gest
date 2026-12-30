import { NextRequest, NextResponse } from "next/server";
import { ensure } from "@/lib/drive/server";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Devuelve el último resultado guardado en `client_ai_runs` para un cliente y preset
 * dentro del flavor activo (evita gastar tokens al reabrir la solapa Marketing & Ads).
 */
export async function GET(request: NextRequest) {
  try {
    const { flavor } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const clientId = request.nextUrl.searchParams.get("clientId")?.trim();
    const preset = request.nextUrl.searchParams.get("preset")?.trim();
    if (!clientId || !preset) {
      return NextResponse.json(
        { ok: false, error: "Indicá clientId y preset." },
        { status: 400 },
      );
    }

    const { data, error } = await db
      .from("client_ai_runs")
      .select("id, provider, model_id, output_format, output_text, output_json, created_at")
      .eq("flavor_id", flavor)
      .eq("client_id", clientId)
      .eq("preset", preset)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      if (isSupabaseSchemaCacheMiss(error)) {
        return NextResponse.json({ ok: true, run: null });
      }
      throw error;
    }

    return NextResponse.json({ ok: true, run: data ?? null });
  } catch (err) {
    if (err instanceof DriveError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Error leyendo historial IA." },
      { status: 500 },
    );
  }
}
