import { NextResponse } from "next/server";
import { pickLatestFeedReelThumbnail } from "@/lib/clients/clientBannerMedia";
import type { OrganicMediaItem } from "@/lib/meta/organicMediaGraph";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { ensure } from "@/lib/drive/server";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Devuelve un mapa liviano `{ [clientId]: proxiedReelThumbnailUrl }` para los banners
 * de `/clients` y `/clients/[id]`, en una sola consulta aislada por `flavor_id`.
 */
export async function GET() {
  try {
    const { flavor } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const { data, error } = await db
      .from("client_instagram_organic_cache")
      .select("client_id, posts")
      .eq("flavor_id", flavor);

    if (error) {
      return NextResponse.json({ ok: true, feedReels: {} });
    }

    const nowMs = Date.now();
    const feedReels: Record<string, string> = {};
    for (const row of data ?? []) {
      const clientId = String(row.client_id ?? "");
      if (!clientId) continue;
      const posts = Array.isArray(row.posts) ? (row.posts as OrganicMediaItem[]) : [];
      const thumb = pickLatestFeedReelThumbnail(posts, nowMs);
      if (thumb) feedReels[clientId] = thumb;
    }

    return NextResponse.json({ ok: true, feedReels });
  } catch (err) {
    if (err instanceof DriveError) {
      return NextResponse.json({ ok: false, error: err.message }, { status: err.status });
    }
    return NextResponse.json({ ok: true, feedReels: {} });
  }
}
