import { NextRequest, NextResponse } from "next/server";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";

/** Alterna favorito para el usuario actual sobre un Pin del mismo flavor. */
export async function POST(request: NextRequest) {
  try {
    const { db, uid, flavor } = await metaFlavorMemberSession();
    const body = (await request.json().catch(() => ({}))) as { pinId?: string };
    const pinId = String(body.pinId ?? "").trim();
    if (!pinId) {
      return NextResponse.json({ ok: false, error: "Falta pinId." }, { status: 400 });
    }

    const { data: pin } = await db
      .from("pinterest_pins")
      .select("id")
      .eq("id", pinId)
      .eq("flavor_id", flavor)
      .maybeSingle();

    if (!pin) {
      return NextResponse.json({ ok: false, error: "Pin no encontrado." }, { status: 404 });
    }

    const { data: existing } = await db
      .from("pinterest_favorites")
      .select("id")
      .eq("user_id", uid)
      .eq("flavor_id", flavor)
      .eq("pin_id", pinId)
      .maybeSingle();

    if (existing) {
      await db.from("pinterest_favorites").delete().eq("id", existing.id);
      return NextResponse.json({ ok: true, isFavorite: false });
    }

    const { error } = await db.from("pinterest_favorites").insert({
      user_id: uid,
      flavor_id: flavor,
      pin_id: pinId,
    });
    if (error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true, isFavorite: true });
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
