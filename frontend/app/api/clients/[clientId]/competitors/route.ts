import { NextRequest, NextResponse } from "next/server";
import { ensure } from "@/lib/drive/server";
import {
  currentPeriodMonth,
  normalizeHandle,
  profileUrlForHandle,
} from "@/lib/instagram-providers";
import { isSupabaseSchemaCacheMiss } from "@/lib/meta/supabaseSchema";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import { getSupabaseAdminClient } from "@/lib/supabase/admin";

type Ctx = { params: Promise<{ clientId: string }> };

const MAX_COMPETITORS_PER_CLIENT = 3;
const POSTS_PER_COMPETITOR = 4;

const COMPETITOR_SELECT_WITH_STORIES =
  "id, instagram_username, display_name, profile_url, active, last_provider, last_synced_at, last_error, created_at, stories, stories_note, stories_synced_at";

const COMPETITOR_SELECT_LEGACY =
  "id, instagram_username, display_name, profile_url, active, last_provider, last_synced_at, last_error, created_at";

function parseStoriesColumn(raw: unknown): Record<string, unknown>[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item) => item && typeof item === "object") as Record<string, unknown>[];
}

async function ensureClientAccess(
  supabase: Awaited<ReturnType<typeof metaFlavorMemberSession>>["supabase"],
  clientId: string,
  flavor: string,
) {
  const { data: row, error } = await supabase
    .from("clients")
    .select("id, flavor_id")
    .eq("id", clientId)
    .maybeSingle();

  if (error || !row || row.flavor_id !== flavor) {
    return false;
  }
  return true;
}

/**
 * Lee competidores y sus posts cacheados en Supabase.
 * Nunca dispara llamadas externas a Bright Data / InstaGapi / Apify.
 */
export async function GET(_request: NextRequest, ctx: Ctx) {
  const { clientId } = await ctx.params;
  try {
    const { supabase, flavor } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const allowed = await ensureClientAccess(supabase, clientId, flavor);
    if (!allowed) {
      return NextResponse.json({ ok: false, error: "Cliente no encontrado" }, { status: 404 });
    }

    let competitorRows: Record<string, unknown>[] | null = null;
    let compErr: { message?: string } | null = null;

    const withStories = await db
      .from("client_competitors")
      .select(COMPETITOR_SELECT_WITH_STORIES)
      .eq("client_id", clientId)
      .eq("active", true)
      .order("created_at", { ascending: true });

    if (withStories.error && isSupabaseSchemaCacheMiss(withStories.error)) {
      const legacy = await db
        .from("client_competitors")
        .select(COMPETITOR_SELECT_LEGACY)
        .eq("client_id", clientId)
        .eq("active", true)
        .order("created_at", { ascending: true });
      competitorRows = (legacy.data ?? []) as Record<string, unknown>[];
      compErr = legacy.error;
    } else {
      competitorRows = (withStories.data ?? []) as Record<string, unknown>[];
      compErr = withStories.error;
    }

    if (compErr) {
      return NextResponse.json({ ok: false, error: compErr.message }, { status: 500 });
    }

    const competitors = competitorRows ?? [];
    const competitorIds = competitors.map((c) => String(c.id ?? ""));

    const postsByCompetitor = new Map<string, Record<string, unknown>[]>();
    if (competitorIds.length > 0) {
      const { data: postRows } = await db
        .from("competitor_posts")
        .select(
          "id, competitor_id, platform_post_id, media_type, permalink, thumbnail_url, media_url, caption, published_at, likes_count, comments_count, views_count, source_provider, raw_metadata, fetched_at",
        )
        .in("competitor_id", competitorIds)
        .order("published_at", { ascending: false, nullsFirst: false })
        .order("fetched_at", { ascending: false })
        .limit(competitorIds.length * 12);

      for (const row of postRows ?? []) {
        const compId = String(row.competitor_id);
        const list = postsByCompetitor.get(compId) ?? [];
        if (list.length < POSTS_PER_COMPETITOR) {
          list.push(row as Record<string, unknown>);
          postsByCompetitor.set(compId, list);
        }
      }
    }

    const periodMonth = currentPeriodMonth();
    const { data: usageRows } = await db
      .from("instagram_provider_usage")
      .select("provider, unit_type, used_units, quota_limit, alert_threshold_pct, circuit_open_until")
      .eq("period_month", periodMonth);

    return NextResponse.json({
      ok: true,
      maxCompetitors: MAX_COMPETITORS_PER_CLIENT,
      competitors: competitors.map((c) => ({
        id: String(c.id),
        username: String(c.instagram_username),
        displayName: String(c.display_name ?? ""),
        profileUrl: String(c.profile_url),
        lastProvider: c.last_provider ? String(c.last_provider) : null,
        lastSyncedAt: c.last_synced_at ? String(c.last_synced_at) : null,
        lastError: c.last_error ? String(c.last_error) : null,
        stories: parseStoriesColumn(c.stories).map((s) => ({
          id: String(s.id ?? ""),
          mediaType: String(s.media_type ?? "STORY"),
          permalink: s.permalink ? String(s.permalink) : undefined,
          thumbnailUrl: s.thumbnail_url ? String(s.thumbnail_url) : undefined,
          mediaUrl: s.media_url ? String(s.media_url) : undefined,
          caption: s.caption ? String(s.caption) : undefined,
          timestamp: s.timestamp ? String(s.timestamp) : undefined,
        })),
        storiesNote: c.stories_note != null ? String(c.stories_note) : null,
        storiesSyncedAt: c.stories_synced_at ? String(c.stories_synced_at) : null,
        posts: (postsByCompetitor.get(String(c.id)) ?? []).map((p) => ({
          id: String(p.platform_post_id),
          mediaType: String(p.media_type ?? "POST"),
          permalink: p.permalink ? String(p.permalink) : undefined,
          thumbnailUrl: p.thumbnail_url ? String(p.thumbnail_url) : undefined,
          mediaUrl: p.media_url ? String(p.media_url) : undefined,
          mediaUrls: (() => {
            const raw =
              p.raw_metadata && typeof p.raw_metadata === "object"
                ? (p.raw_metadata as Record<string, unknown>).media_urls
                : undefined;
            if (!Array.isArray(raw)) return undefined;
            const urls = raw.filter((u): u is string => typeof u === "string" && u.trim() !== "");
            return urls.length > 1 ? urls : undefined;
          })(),
          caption: p.caption ? String(p.caption) : undefined,
          publishedAt: p.published_at ? String(p.published_at) : undefined,
          likesCount: p.likes_count != null ? Number(p.likes_count) : undefined,
          commentsCount: p.comments_count != null ? Number(p.comments_count) : undefined,
          viewsCount: p.views_count != null ? Number(p.views_count) : undefined,
          sourceProvider: String(p.source_provider ?? ""),
        })),
      })),
      usage: (usageRows ?? []).map((u) => ({
        provider: String(u.provider),
        unitType: String(u.unit_type),
        usedUnits: Number(u.used_units ?? 0),
        quotaLimit: Number(u.quota_limit ?? 0),
        alertThresholdPct: Number(u.alert_threshold_pct ?? 80),
        circuitOpenUntil: u.circuit_open_until ? String(u.circuit_open_until) : null,
      })),
    });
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

/** Agrega un competidor (máximo 3 activos por cliente). */
export async function POST(request: NextRequest, ctx: Ctx) {
  const { clientId } = await ctx.params;
  try {
    const { supabase, flavor } = await metaFlavorMemberSession();
    const db = getSupabaseAdminClient();
    ensure(db, "Falta configurar Supabase en el servidor.", 503);

    const allowed = await ensureClientAccess(supabase, clientId, flavor);
    if (!allowed) {
      return NextResponse.json({ ok: false, error: "Cliente no encontrado" }, { status: 404 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      username?: string;
      displayName?: string;
    };

    const handle = normalizeHandle(String(body.username ?? ""));
    if (!handle || !/^[a-z0-9._]{1,30}$/i.test(handle)) {
      return NextResponse.json(
        { ok: false, error: "Ingresá un @usuario o URL válida de Instagram." },
        { status: 400 },
      );
    }

    const { count } = await db
      .from("client_competitors")
      .select("id", { count: "exact", head: true })
      .eq("client_id", clientId)
      .eq("active", true);

    if ((count ?? 0) >= MAX_COMPETITORS_PER_CLIENT) {
      return NextResponse.json(
        {
          ok: false,
          error: `Máximo ${MAX_COMPETITORS_PER_CLIENT} competidores activos por cliente para cuidar la cuota.`,
        },
        { status: 409 },
      );
    }

    const now = new Date().toISOString();
    const { data: inserted, error } = await db
      .from("client_competitors")
      .upsert(
        {
          client_id: clientId,
          flavor_id: flavor,
          instagram_username: handle,
          display_name: String(body.displayName ?? "").trim().slice(0, 80),
          profile_url: profileUrlForHandle(handle),
          active: true,
          updated_at: now,
        },
        { onConflict: "client_id,instagram_username" },
      )
      .select("id, instagram_username, display_name, profile_url, last_provider, last_synced_at, last_error")
      .single();

    if (error || !inserted) {
      return NextResponse.json(
        { ok: false, error: error?.message ?? "No se pudo guardar el competidor." },
        { status: 500 },
      );
    }

    return NextResponse.json({
      ok: true,
      competitor: {
        id: String(inserted.id),
        username: String(inserted.instagram_username),
        displayName: String(inserted.display_name ?? ""),
        profileUrl: String(inserted.profile_url),
        lastProvider: inserted.last_provider ? String(inserted.last_provider) : null,
        lastSyncedAt: inserted.last_synced_at ? String(inserted.last_synced_at) : null,
        lastError: inserted.last_error ? String(inserted.last_error) : null,
        stories: [],
        storiesNote: null,
        storiesSyncedAt: null,
        posts: [],
      },
    });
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
