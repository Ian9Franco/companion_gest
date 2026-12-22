import { NextResponse } from "next/server";
import {
  apifyInstagramConfigured,
  fetchInstagramOrganicBatchViaApify,
} from "@/lib/apify/instagramOrganic";
import { syncClientInstagramOrganic } from "@/lib/apify/syncClientInstagramOrganic";
import { resolveInstagramProfileFromClient } from "@/lib/clients/resolveInstagramProfile";
import { loadMetaCredentialState } from "@/lib/meta/credentials";
import { organicUsesMetaGraph } from "@/lib/meta/organicExternalFallback";
import { fetchIgMediaAndStoriesByUsername } from "@/lib/meta/organicMediaGraph";
import { metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { asDossier } from "@/lib/supabase/workspace";

/**
 * Sync masivo batch (2 runs Apify: posts + stories) solo para administradores
 * del flavor activo. Actualiza caché y registra nuevas publicaciones/historias en audit_log.
 */
export async function POST() {
  try {
    const { db, flavor, supabase } = await metaFlavorMemberSession();
    const { data: isFlavorAdmin } = await supabase.rpc("is_flavor_admin", {
      p_flavor: flavor,
    });
    if (!isFlavorAdmin) {
      return NextResponse.json(
        { error: "Solo administradores pueden ejecutar el sync masivo de Instagram." },
        { status: 403 },
      );
    }

    // `fanger` (token personal solo para Ads) no usa Meta Graph: va directo a Apify.
    if (!organicUsesMetaGraph(flavor) && !apifyInstagramConfigured()) {
      return NextResponse.json(
        { error: "Falta APIFY_API_TOKEN en el servidor." },
        { status: 503 },
      );
    }

    const { data: clients, error } = await db
      .from("clients")
      .select("id, flavor_id, website_url, dossier")
      .eq("flavor_id", flavor)
      .is("deleted_at", null)
      .limit(50);

    if (error) {
      return NextResponse.json({ error: "No se pudieron leer los clientes." }, { status: 500 });
    }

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
      if (!profile) continue;
      targets.push({
        clientId: String(row.id),
        flavorId: String(row.flavor_id),
        username: profile.username,
        profileUrl: profile.profileUrl,
      });
    }

    if (targets.length === 0) {
      return NextResponse.json({
        ok: true,
        runsUsed: 0,
        synced: 0,
        total: 0,
        failed: [],
      });
    }

    // System User (palo-alto, companion, …): Meta Graph. `fanger` sigue por Apify.
    if (organicUsesMetaGraph(flavor)) {
      const cred = await loadMetaCredentialState(db, flavor);
      if (cred.tokens.length === 0) {
        return NextResponse.json(
          { error: `No hay token Meta configurado para ${flavor}.` },
          { status: 503 },
        );
      }

      const synced: string[] = [];
      const failed: { clientId: string; message: string }[] = [];

      for (const target of targets) {
        try {
          const metaResult = await fetchIgMediaAndStoriesByUsername(
            cred.tokens[0],
            target.username,
            { postsLimit: 4, includeStories: true },
          );
          if (!metaResult.matched) {
            failed.push({ clientId: target.clientId, message: "not_authorized_in_meta_token" });
            continue;
          }
          const fetchedAt = new Date().toISOString();
          await db.from("client_instagram_organic_cache").upsert(
            {
              client_id: target.clientId,
              flavor_id: target.flavorId,
              instagram_username: target.username,
              posts: metaResult.posts,
              stories: metaResult.stories,
              stories_note:
                metaResult.stories.length === 0
                  ? "No hay historias activas en este momento (últimas 24 h)."
                  : null,
              fetched_at: fetchedAt,
              last_sync_source: "manual",
              sync_status: "idle",
              last_error: null,
              updated_at: fetchedAt,
            },
            { onConflict: "client_id" },
          );
          synced.push(target.clientId);
        } catch (e) {
          failed.push({
            clientId: target.clientId,
            message: e instanceof Error ? e.message : "meta_sync_failed",
          });
        }
      }

      return NextResponse.json({
        ok: true,
        source: "meta",
        runsUsed: 0,
        synced: synced.length,
        total: targets.length,
        failed,
      });
    }

    const batchResults = await fetchInstagramOrganicBatchViaApify(
      targets.map((t) => ({ username: t.username, profileUrl: t.profileUrl })),
      { postsLimit: 4, includeStories: true },
    );

    const synced: string[] = [];
    const failed: { clientId: string; message: string }[] = [];

    for (const target of targets) {
      const key = target.username.trim().toLowerCase().replace(/^@/, "");
      try {
        const res = await syncClientInstagramOrganic(db, {
          clientId: target.clientId,
          flavorId: target.flavorId,
          username: target.username,
          profileUrl: target.profileUrl,
          postsLimit: 4,
          source: "manual",
          force: true,
          prefetchedResult: batchResults.get(key),
        });
        if (res.ok) synced.push(target.clientId);
        else failed.push({ clientId: target.clientId, message: res.lastError ?? "empty" });
      } catch (e) {
        failed.push({
          clientId: target.clientId,
          message: e instanceof Error ? e.message : "sync_failed",
        });
      }
    }

    return NextResponse.json({
      ok: true,
      runsUsed: 2,
      synced: synced.length,
      total: targets.length,
      failed,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "No se pudo sincronizar Instagram.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
