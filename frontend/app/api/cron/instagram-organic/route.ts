import { NextRequest, NextResponse } from "next/server";
import { apifyInstagramConfigured } from "@/lib/apify/instagramOrganic";
import { syncClientInstagramOrganic } from "@/lib/apify/syncClientInstagramOrganic";
import { resolveInstagramProfileFromClient } from "@/lib/clients/resolveInstagramProfile";
import { getCronSecret } from "@/lib/meta/config";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { asDossier } from "@/lib/supabase/workspace";

/** Bulk diario: sincroniza feeds IG cacheados (Apify). Requiere migración + APIFY_API_TOKEN. */
export async function GET(request: NextRequest) {
  const secret = getCronSecret();
  const auth = request.headers.get("authorization") ?? "";
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  if (!apifyInstagramConfigured()) {
    return NextResponse.json({ error: "apify_not_configured" }, { status: 503 });
  }

  const db = getSupabaseAdminClient();
  if (!db) {
    return NextResponse.json({ error: "server_misconfigured" }, { status: 503 });
  }

  const flavorFilter = request.nextUrl.searchParams.get("flavor")?.trim();
  const limit = Math.min(
    50,
    Math.max(1, Number(request.nextUrl.searchParams.get("limit") ?? "20") || 20),
  );

  let query = db
    .from("clients")
    .select("id, flavor_id, website_url, dossier")
    .is("deleted_at", null);

  if (flavorFilter) {
    query = query.eq("flavor_id", flavorFilter);
  }

  const { data: clients, error } = await query.limit(limit);
  if (error) {
    return NextResponse.json({ error: "list_clients_failed" }, { status: 500 });
  }

  const synced: string[] = [];
  const skipped: string[] = [];
  const failed: { clientId: string; message: string }[] = [];

  for (const row of clients ?? []) {
    const dossier = asDossier(row.dossier);
    const profile = resolveInstagramProfileFromClient(
      { websiteUrl: row.website_url ? String(row.website_url) : undefined },
      dossier,
    );
    if (!profile) {
      skipped.push(String(row.id));
      continue;
    }

    try {
      const result = await syncClientInstagramOrganic(db, {
        clientId: String(row.id),
        flavorId: String(row.flavor_id),
        username: profile.username,
        profileUrl: profile.profileUrl,
        postsLimit: 4,
        source: "cron",
        force: false,
      });
      if (result.ok) synced.push(String(row.id));
      else failed.push({ clientId: String(row.id), message: result.lastError ?? "empty" });
    } catch (e) {
      failed.push({
        clientId: String(row.id),
        message: e instanceof Error ? e.message : "sync_failed",
      });
    }
  }

  return NextResponse.json({
    ok: true,
    flavor: flavorFilter ?? null,
    synced: synced.length,
    skipped: skipped.length,
    failed,
    syncedClientIds: synced,
  });
}