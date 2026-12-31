import { NextRequest, NextResponse } from "next/server";
import { FLAVORS } from "@/lib/flavors";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { UserFlavorOption } from "@/lib/auth/flavorPicker";

/**
 * Devuelve únicamente los flavors a los que pertenece el usuario autenticado
 * (con nombre, tagline, logo y color). Nunca se expone antes de autenticar.
 */
export async function GET(request: NextRequest) {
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

    const [profileRes, membershipsRes] = await Promise.all([
      admin
        .from("profiles")
        .select("display_name, name, username, email, active_flavor_id, flavor_id, approval_status")
        .eq("id", user.id)
        .maybeSingle(),
      admin
        .from("user_flavors")
        .select("flavor_id")
        .eq("user_id", user.id),
    ]);

    const profile = profileRes.data;
    if (!profile || profile.approval_status !== "approved") {
      return NextResponse.json(
        { ok: false, error: "Tu cuenta todavía no está aprobada." },
        { status: 403 },
      );
    }

    const memberIds = Array.from(
      new Set((membershipsRes.data ?? []).map((r) => String(r.flavor_id)).filter(Boolean)),
    );

    if (memberIds.length === 0) {
      return NextResponse.json({
        ok: true,
        displayName:
          String(profile.display_name ?? "").trim() ||
          String(profile.name ?? "").trim() ||
          String(profile.username ?? "").trim() ||
          "equipo",
        activeFlavorId: null,
        flavors: [] as UserFlavorOption[],
      });
    }

    const { data: dbFlavors } = await admin
      .from("flavors")
      .select("id, name, tagline")
      .in("id", memberIds);

    const dbById = new Map((dbFlavors ?? []).map((f) => [String(f.id), f]));

    const flavors: UserFlavorOption[] = memberIds.map((id) => {
      const staticCfg = FLAVORS[id];
      const dbRow = dbById.get(id);
      return {
        id,
        name: String(dbRow?.name || staticCfg?.agencyName || id),
        tagline: String(dbRow?.tagline || staticCfg?.tagline || ""),
        logo: staticCfg?.logoLightBg || staticCfg?.logoDarkBg || "/companion.jpg",
        color: staticCfg?.colors?.primary || "#141413",
      };
    });

    const activeRaw = profile.active_flavor_id || profile.flavor_id;
    const activeFlavorId =
      activeRaw && memberIds.includes(String(activeRaw))
        ? String(activeRaw)
        : flavors[0]?.id ?? null;

    const displayName =
      String(profile.display_name ?? "").trim() ||
      String(profile.name ?? "").trim() ||
      String(profile.username ?? "").trim() ||
      String(profile.email ?? "").split("@")[0] ||
      "equipo";

    return NextResponse.json({
      ok: true,
      displayName,
      activeFlavorId,
      flavors,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Error inesperado." },
      { status: 500 },
    );
  }
}
