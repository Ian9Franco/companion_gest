import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Valida en el servidor que el usuario autenticado pertenezca al flavor pedido
 * y actualiza únicamente `profiles.active_flavor_id` (sin tocar `profiles.flavor_id`).
 * Usado tanto por el paso post-login como por `switchAgency` dentro de la app.
 */
export async function POST(request: NextRequest) {
  try {
    const supabase = await createSupabaseServerClient();
    const admin = getSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json({ ok: false, error: "Servicio no disponible." }, { status: 503 });
    }

    const authHeader = request.headers.get("authorization");
    const bearerToken = authHeader?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || "";
    let user = null;
    if (bearerToken) {
      const { data } = await admin.auth.getUser(bearerToken);
      user = data.user ?? null;
    }
    if (!user && supabase) {
      const { data } = await supabase.auth.getUser();
      user = data.user ?? null;
    }
    if (!user) {
      return NextResponse.json({ ok: false, error: "No autenticado." }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as { flavorId?: unknown };
    const flavorId = typeof body.flavorId === "string" ? body.flavorId.trim() : "";
    if (!flavorId) {
      return NextResponse.json({ ok: false, error: "Falta flavorId." }, { status: 400 });
    }

    const { data: membership, error: memErr } = await admin
      .from("user_flavors")
      .select("flavor_id")
      .eq("user_id", user.id)
      .eq("flavor_id", flavorId)
      .maybeSingle();

    if (memErr || !membership) {
      return NextResponse.json(
        { ok: false, error: "No tenés acceso a este flavor." },
        { status: 403 },
      );
    }

    const { data: profile } = await admin
      .from("profiles")
      .select("approval_status")
      .eq("id", user.id)
      .maybeSingle();

    if (!profile || profile.approval_status !== "approved") {
      return NextResponse.json(
        { ok: false, error: "Tu cuenta todavía no está aprobada." },
        { status: 403 },
      );
    }

    // Actualiza SOLO active_flavor_id (el trigger de flavor_id no se toca).
    const { error: updateErr } = await admin
      .from("profiles")
      .update({ active_flavor_id: flavorId })
      .eq("id", user.id);

    if (updateErr) {
      return NextResponse.json(
        { ok: false, error: "No se pudo actualizar el flavor activo." },
        { status: 500 },
      );
    }

    return NextResponse.json({ ok: true, flavorId });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Error inesperado." },
      { status: 500 },
    );
  }
}
