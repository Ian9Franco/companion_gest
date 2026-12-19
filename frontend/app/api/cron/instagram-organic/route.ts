import { NextRequest, NextResponse } from "next/server";
import {
  apifyInstagramConfigured,
  fetchInstagramOrganicBatchViaApify,
} from "@/lib/apify/instagramOrganic";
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

  const targets: {
    clientId: string;
    flavorId: string;
    username: string;
    profileUrl: string;
  }[] = [];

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
    targets.push({
      clientId: String(row.id),
      flavorId: String(row.flavor_id),
      username: profile.username,
      profileUrl: profile.profileUrl,
    });
  }

  let batchResults = new Map<string, Awaited<ReturnType<typeof fetchInstagramOrganicBatchViaApify>> extends Map<string, infer V> ? V : never>();
  if (targets.length > 0) {
    try {
      batchResults = await fetchInstagramOrganicBatchViaApify(
        targets.map((t) => ({ username: t.username, profileUrl: t.profileUrl })),
        { postsLimit: 4, includeStories: true },
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : "batch_sync_failed";
      return NextResponse.json({
        ok: false,
        flavor: flavorFilter ?? null,
        error: msg,
        synced: 0,
        skipped: skipped.length,
        failed: targets.map((t) => ({ clientId: t.clientId, message: msg })),
      }, { status: 502 });
    }
  }

  for (const target of targets) {
    const key = target.username.trim().toLowerCase().replace(/^@/, "");
    const prefetchedResult = batchResults.get(key);
    try {
      const result = await syncClientInstagramOrganic(db, {
        clientId: target.clientId,
        flavorId: target.flavorId,
        username: target.username,
        profileUrl: target.profileUrl,
        postsLimit: 4,
        source: "cron",
        force: false,
        prefetchedResult,
      });
      if (result.ok) synced.push(target.clientId);
      else failed.push({ clientId: target.clientId, message: result.lastError ?? "empty" });
    } catch (e) {
      failed.push({
        clientId: target.clientId,
        message: e instanceof Error ? e.message : "sync_failed",
      });
    }
  }

  return NextResponse.json({
    ok: true,
    flavor: flavorFilter ?? null,
    runsUsed: targets.length > 0 ? 2 : 0,
    synced: synced.length,
    skipped: skipped.length,
    failed,
    syncedClientIds: synced,
  });
}