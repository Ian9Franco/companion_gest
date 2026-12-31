import { randomUUID } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  apifyInstagramConfigured,
  fetchInstagramOrganicBatchViaApify,
} from "@/lib/apify/instagramOrganic";
import { readInstagramOrganicCache } from "@/lib/apify/instagramOrganicCache";
import { syncClientInstagramOrganic } from "@/lib/apify/syncClientInstagramOrganic";
import {
  listClientIdsWithPendingOrganic,
  runAutoVerifyForClient,
} from "@/lib/planner/autoVerifyRunner";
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
  const onlyPending = request.nextUrl.searchParams.get("onlyPending") === "1";
  const limit = Math.min(
    50,
    Math.max(1, Number(request.nextUrl.searchParams.get("limit") ?? "20") || 20),
  );

  const pendingClientIds = onlyPending
    ? await listClientIdsWithPendingOrganic(db, flavorFilter)
    : null;
  if (onlyPending && (!pendingClientIds || pendingClientIds.size === 0)) {
    return NextResponse.json({
      ok: true,
      flavor: flavorFilter ?? null,
      onlyPending: true,
      runsUsed: 0,
      synced: 0,
      notified: 0,
      skipped: 0,
      failed: [],
      verify: { checked: 0, verified: 0, suggested: 0, missing: 0 },
    });
  }

  let query = db
    .from("clients")
    .select("id, name, flavor_id, website_url, dossier")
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
  let notified = 0;

  const targets: {
    clientId: string;
    clientName: string;
    flavorId: string;
    username: string;
    profileUrl: string;
  }[] = [];

  for (const row of clients ?? []) {
    if (pendingClientIds && !pendingClientIds.has(String(row.id))) {
      skipped.push(String(row.id));
      continue;
    }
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
      clientName: String(row.name ?? profile.username),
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

  const verifyTotals = { checked: 0, verified: 0, suggested: 0, missing: 0 };

  for (const target of targets) {
    const key = target.username.trim().toLowerCase().replace(/^@/, "");
    const prefetchedResult = batchResults.get(key);
    try {
      const prevCache = await readInstagramOrganicCache(db, target.clientId);
      const hadPrevCache = Boolean(prevCache?.last_synced_at);
      const prevPostIds = new Set((prevCache?.posts ?? []).map((p) => p.id));
      const prevStoryIds = new Set((prevCache?.stories ?? []).map((s) => s.id));

      const result = await syncClientInstagramOrganic(db, {
        clientId: target.clientId,
        flavorId: target.flavorId,
        username: target.username,
        profileUrl: target.profileUrl,
        postsLimit: 4,
        includeStories: true,
        source: "cron",
        force: false,
        prefetchedResult,
      });
      if (result.ok) {
        synced.push(target.clientId);

        try {
          const vSum = await runAutoVerifyForClient(db, {
            flavorId: target.flavorId,
            clientId: target.clientId,
            clientName: target.clientName,
            mode: "organic",
            organicItems: [
              ...(result.posts ?? []),
              ...(result.stories ?? []),
            ],
          });
          verifyTotals.checked += vSum.checked;
          verifyTotals.verified += vSum.verified;
          verifyTotals.suggested += vSum.suggested;
          verifyTotals.missing += vSum.missing;
          notified += vSum.notified;
        } catch (vErr) {
          console.warn(
            "[cron/instagram-organic] auto-verify failed:",
            vErr instanceof Error ? vErr.message : String(vErr),
          );
        }

        if (hadPrevCache) {
          const newPostsCount = (result.posts ?? []).filter((p) => !prevPostIds.has(p.id)).length;
          const newStoriesCount = (result.stories ?? []).filter((s) => !prevStoryIds.has(s.id)).length;

          if (newPostsCount > 0 || newStoriesCount > 0) {
            const { data: subscribers } = await db
              .from("user_client_priorities")
              .select("user_id")
              .eq("client_id", target.clientId)
              .eq("flavor_id", target.flavorId);

            if (subscribers && subscribers.length > 0) {
              const parts: string[] = [];
              if (newPostsCount > 0) {
                parts.push(
                  `${newPostsCount} ${newPostsCount === 1 ? "nueva publicación" : "nuevas publicaciones"}`,
                );
              }
              if (newStoriesCount > 0) {
                parts.push(
                  `${newStoriesCount} ${newStoriesCount === 1 ? "nueva historia" : "nuevas historias"}`,
                );
              }
              const title = `Instagram · ${target.clientName}`;
              const body = `@${target.username}: ${parts.join(" y ")}.`;
              const rows = subscribers.map((sub) => ({
                id: randomUUID(),
                flavor_id: target.flavorId,
                recipient_id: String(sub.user_id),
                kind: "client",
                title,
                body,
                link_href: `/clients/${target.clientId}`,
              }));
              const { error: notifError } = await db.from("notifications").insert(rows);
              if (!notifError) {
                notified += rows.length;
              } else {
                console.warn("[cron/instagram-organic] notification insert failed:", notifError.message);
              }
            }
          }
        }
      } else {
        failed.push({ clientId: target.clientId, message: result.lastError ?? "empty" });
      }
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
    onlyPending,
    runsUsed: targets.length > 0 ? 2 : 0,
    synced: synced.length,
    notified,
    skipped: skipped.length,
    failed,
    verify: verifyTotals,
    syncedClientIds: synced,
  });
}