import { readInstagramOrganicCache } from "@/lib/apify/instagramOrganicCache";
import {
  estimateCatalogTicket,
  type CatalogTicketEstimate,
} from "@/lib/ecommerce/catalogTicketEstimator";
import {
  computeAttributionEfficiency,
  computeEstimatedRoasBand,
} from "@/lib/ecommerce/ticketStats";
import { parseActionsSummary } from "@/lib/meta/graph";
import { computeWebMetaRoas } from "@/lib/meta/webMetaRoas";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  buildMetricsComparison,
  pctDelta,
  resolveDateWindows,
  type PeriodSummaryMetrics,
} from "./periodComparison";
import {
  formatAccountHealthSnapshot,
  type RawMetaAccountHealth,
} from "./metaLiveHandlers";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

export type FlavorClientRecord = {
  id: string;
  name: string;
  industry?: string | null;
  palette?: string | null;
  website_url?: string | null;
  next_milestone?: string | null;
  description?: string | null;
  dossier?: unknown;
  member_ids?: string[] | null;
  flavor_id: string;
  archived_at?: string | null;
  updated_at?: string | null;
};

function avgOrNull(values: Array<number | null | undefined>): number | null {
  const valid = values.filter((v): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0);
  if (valid.length === 0) return null;
  return Math.round((valid.reduce((s, v) => s + v, 0) / valid.length) * 100) / 100;
}

function roundOrNull(value: number | null, digits = 2): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

function isCarouselType(mediaType: string | undefined, slideCount: number): boolean {
  const t = (mediaType ?? "").toUpperCase();
  return t.includes("CAROUSEL") || t.includes("SIDECAR") || slideCount > 1;
}

function asPositiveNumber(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function asClampedInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

const BENCHMARK_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function readCachedCatalogBenchmark(dossier: unknown): CatalogTicketEstimate | null {
  if (!dossier || typeof dossier !== "object") return null;
  const bench = (dossier as Record<string, unknown>).catalogBenchmark;
  if (!bench || typeof bench !== "object") return null;
  const typed = bench as CatalogTicketEstimate;
  if (!typed.ok || !typed.stats?.medianPrice) return null;
  return typed;
}

function isBenchmarkFresh(bench: CatalogTicketEstimate): boolean {
  const ts = Date.parse(bench.scrapedAt ?? "");
  return Number.isFinite(ts) && Date.now() - ts < BENCHMARK_MAX_AGE_MS;
}

async function buildAttributionContext(db: AdminDb, client: FlavorClientRecord) {
  const dossier =
    client.dossier && typeof client.dossier === "object"
      ? (client.dossier as Record<string, unknown>)
      : {};
  const services = Array.isArray(dossier.services) ? dossier.services : [];
  const serviceTypes = services
    .filter((s) => s && typeof s === "object" && (s as { active?: unknown }).active !== false)
    .map((s) => String((s as { type?: unknown }).type ?? ""))
    .filter(Boolean);

  const dossierText = [
    client.description,
    dossier.brief,
    dossier.communicationStrategy,
    dossier.activePromos,
    dossier.responseProtocol,
  ]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .join(" \n ");

  const { data: googleLinks } = await db
    .from("client_ad_account_links")
    .select("id")
    .eq("client_id", client.id)
    .eq("flavor_id", client.flavor_id)
    .eq("source", "google")
    .eq("active", true)
    .limit(1);

  return {
    dossierText,
    serviceTypes,
    hasGoogleAdsLink: Boolean(googleLinks && googleLinks.length > 0),
  };
}

export async function handleEstimateClientEcommerceTicket(
  db: AdminDb,
  client: FlavorClientRecord,
  args: Record<string, unknown>,
  options: { canPersist?: boolean } = {},
) {
  const canPersist = options.canPersist === true;
  const refresh = Boolean(args.refresh);
  const overrideUrl = typeof args.websiteUrl === "string" ? args.websiteUrl.trim() : "";
  const targetUrl = overrideUrl || (client.website_url ?? "").trim();
  const cached = !overrideUrl ? readCachedCatalogBenchmark(client.dossier) : null;
  const attrCtx = await buildAttributionContext(db, client);
  const attributionEfficiency = computeAttributionEfficiency(attrCtx);

  if (cached && !refresh && isBenchmarkFresh(cached)) {
    return {
      client: { id: client.id, name: client.name, websiteUrl: targetUrl || cached.websiteUrl },
      cached: true,
      estimate: cached,
      attributionEfficiency,
    };
  }

  if (!targetUrl) {
    return {
      client: { id: client.id, name: client.name, websiteUrl: null },
      cached: false,
      ok: false,
      message:
        "El cliente no tiene `websiteUrl` cargada en su ficha. Pasá `websiteUrl` o actualizala con `update_client_dossier_field`.",
      attributionEfficiency,
    };
  }

  const estimate = await estimateCatalogTicket(targetUrl);

  // Solo persistir en `dossier.catalogBenchmark` cuando el token tiene scope `clients:write`.
  const persisted = Boolean(canPersist && estimate.ok && estimate.stats && !overrideUrl);
  if (persisted) {
    const prevDossier =
      client.dossier && typeof client.dossier === "object"
        ? { ...(client.dossier as Record<string, unknown>) }
        : {};
    prevDossier.catalogBenchmark = estimate;
    await db
      .from("clients")
      .update({ dossier: prevDossier })
      .eq("id", client.id)
      .eq("flavor_id", client.flavor_id);
  }

  return {
    client: { id: client.id, name: client.name, websiteUrl: targetUrl },
    cached: false,
    persisted,
    estimate,
    attributionEfficiency,
  };
}

function extractUsernameFromDossier(dossier: unknown): string {
  if (!dossier || typeof dossier !== "object") return "";
  const d = dossier as Record<string, unknown>;
  const raw =
    typeof d.instagramHandle === "string"
      ? d.instagramHandle
      : typeof d.instagram === "string"
        ? d.instagram
        : "";
  return raw.trim().replace(/^@/, "");
}

export function computeHalfWindowTrend(
  rows: Array<{
    metric_date: string;
    spend: number;
    impressions: number;
    clicks: number;
    frequency: number | null;
  }>,
) {
  const sorted = [...rows].sort((a, b) => a.metric_date.localeCompare(b.metric_date));
  if (sorted.length < 4) return null;
  const mid = Math.floor(sorted.length / 2);

  const summarize = (chunk: typeof sorted) => {
    let spend = 0;
    let impressions = 0;
    let clicks = 0;
    let freqWeighted = 0;
    let freqWeight = 0;
    for (const r of chunk) {
      spend += r.spend;
      impressions += r.impressions;
      clicks += r.clicks;
      if (r.frequency != null && r.impressions > 0) {
        freqWeighted += r.frequency * r.impressions;
        freqWeight += r.impressions;
      }
    }
    return {
      spend,
      ctr: impressions > 0 ? (clicks / impressions) * 100 : null,
      cpc: clicks > 0 ? spend / clicks : null,
      frequency: freqWeight > 0 ? freqWeighted / freqWeight : null,
    };
  };

  const h1 = summarize(sorted.slice(0, mid));
  const h2 = summarize(sorted.slice(mid));
  const pct = (a: number | null, b: number | null) =>
    a != null && b != null && a > 0 ? Math.round(((b - a) / a) * 1000) / 10 : null;

  const ctrDeltaPct = pct(h1.ctr, h2.ctr);
  const frequencyDeltaPct = pct(h1.frequency, h2.frequency);
  const fatigueFlag = Boolean(
    h2.frequency != null && h2.frequency >= 3.2 && ctrDeltaPct != null && ctrDeltaPct <= -15,
  );

  return {
    firstHalf: {
      days: mid,
      spend: roundOrNull(h1.spend),
      ctrPct: roundOrNull(h1.ctr),
      cpc: roundOrNull(h1.cpc),
      avgFrequency: roundOrNull(h1.frequency),
    },
    secondHalf: {
      days: sorted.length - mid,
      spend: roundOrNull(h2.spend),
      ctrPct: roundOrNull(h2.ctr),
      cpc: roundOrNull(h2.cpc),
      avgFrequency: roundOrNull(h2.frequency),
    },
    deltas: {
      spendPct: pct(h1.spend, h2.spend),
      ctrPct: ctrDeltaPct,
      cpcPct: pct(h1.cpc, h2.cpc),
      frequencyPct: frequencyDeltaPct,
    },
    fatigueFlag,
  };
}

export async function handleGetClientInstagramOrganic(
  db: AdminDb,
  client: FlavorClientRecord,
  args: Record<string, unknown>,
) {
  const limit = asClampedInt(args.limit, 12, 1, 24);
  const includeStories = args.includeStories !== false;
  const cache = await readInstagramOrganicCache(db, client.id);
  const fallbackHandle = extractUsernameFromDossier(client.dossier);

  if (!cache || cache.flavor_id !== client.flavor_id) {
    return {
      client: { id: client.id, name: client.name, instagramUsername: fallbackHandle || null },
      cached: false,
      message:
        "No hay caché orgánico de Instagram sincronizado para este cliente todavía. Pedí sincronizar desde la ficha del cliente.",
      posts: [],
      stories: [],
    };
  }

  const posts = cache.posts.slice(0, limit).map((p) => {
    const mediaUrls = Array.isArray(p.media_urls) ? p.media_urls : [];
    const slideCount = mediaUrls.length || (p.thumbnail_url || p.media_url ? 1 : 0);
    return {
      id: p.id,
      mediaType: p.media_type ?? "POST",
      isCarousel: isCarouselType(p.media_type, mediaUrls.length),
      slideCount,
      permalink: p.permalink ?? null,
      thumbnailUrl: p.thumbnail_url ?? null,
      mediaUrl: p.media_url ?? null,
      mediaUrls: mediaUrls.length > 0 ? mediaUrls : undefined,
      caption: p.caption ?? null,
      publishedAt: p.timestamp ?? null,
      likesCount: typeof p.like_count === "number" ? p.like_count : null,
      commentsCount: typeof p.comments_count === "number" ? p.comments_count : null,
      sharesCount: typeof p.shares_count === "number" ? p.shares_count : null,
    };
  });

  const stories = includeStories
    ? cache.stories.slice(0, 15).map((s) => ({
        id: s.id,
        permalink: s.permalink ?? null,
        thumbnailUrl: s.thumbnail_url ?? null,
        mediaUrl: s.media_url ?? null,
        timestamp: s.timestamp ?? null,
        caption: s.caption ?? null,
      }))
    : [];

  return {
    client: {
      id: client.id,
      name: client.name,
      instagramUsername: cache.instagram_username || fallbackHandle || null,
    },
    cached: posts.length > 0 || Boolean(cache.last_synced_at),
    syncStatus: cache.sync_status,
    fetchedAt: cache.last_synced_at,
    lastError: cache.last_error,
    hints: cache.hints,
    summary: {
      postCount: posts.length,
      storyCount: stories.length,
      carouselCount: posts.filter((p) => p.isCarousel).length,
      reelCount: posts.filter((p) => p.mediaType.toUpperCase().includes("REEL")).length,
      avgLikes: avgOrNull(posts.map((p) => p.likesCount)),
      avgComments: avgOrNull(posts.map((p) => p.commentsCount)),
      avgShares: avgOrNull(posts.map((p) => p.sharesCount)),
    },
    posts,
    stories,
  };
}

export async function handleGetClientCompetitorsFeed(
  db: AdminDb,
  client: FlavorClientRecord,
  args: Record<string, unknown>,
) {
  const postsPerCompetitor = asClampedInt(args.postsPerCompetitor, 6, 1, 12);
  const includeInactive = Boolean(args.includeInactive);

  let compQuery = db
    .from("client_competitors")
    .select(
      "id, instagram_username, display_name, profile_url, active, last_provider, last_synced_at, last_error",
    )
    .eq("client_id", client.id)
    .eq("flavor_id", client.flavor_id)
    .order("created_at", { ascending: true });

  if (!includeInactive) compQuery = compQuery.eq("active", true);

  const { data: compRows, error: compError } = await compQuery;
  if (compError) throw new Error(compError.message);
  if (!compRows || compRows.length === 0) {
    return {
      client: { id: client.id, name: client.name },
      competitorCount: 0,
      message: "Este cliente no tiene competidores monitoreados todavía.",
      competitors: [],
    };
  }

  const compIds = compRows.map((c) => c.id as string);
  const { data: postRows, error: postError } = await db
    .from("competitor_posts")
    .select(
      "competitor_id, platform_post_id, media_type, permalink, thumbnail_url, media_url, caption, published_at, likes_count, comments_count, views_count, source_provider, raw_metadata",
    )
    .eq("client_id", client.id)
    .eq("flavor_id", client.flavor_id)
    .in("competitor_id", compIds)
    .order("published_at", { ascending: false, nullsFirst: false })
    .limit(compIds.length * postsPerCompetitor * 2);

  if (postError) throw new Error(postError.message);

  const grouped = new Map<string, Array<Record<string, unknown>>>();
  for (const row of postRows ?? []) {
    const cid = String(row.competitor_id);
    const list = grouped.get(cid) ?? [];
    if (list.length < postsPerCompetitor) {
      list.push(row as Record<string, unknown>);
      grouped.set(cid, list);
    }
  }

  const competitors = compRows.map((comp) => {
    const rawList = grouped.get(String(comp.id)) ?? [];
    const posts = rawList.map((row) => {
      const meta =
        row.raw_metadata && typeof row.raw_metadata === "object"
          ? (row.raw_metadata as Record<string, unknown>)
          : null;
      const mediaUrls = Array.isArray(meta?.media_urls)
        ? meta.media_urls.filter((u): u is string => typeof u === "string")
        : [];
      const mediaType = String(row.media_type ?? "POST");
      return {
        platformPostId: String(row.platform_post_id ?? ""),
        mediaType,
        isCarousel: isCarouselType(mediaType, mediaUrls.length),
        slideCount: mediaUrls.length || (row.thumbnail_url || row.media_url ? 1 : 0),
        permalink: row.permalink ? String(row.permalink) : null,
        thumbnailUrl: row.thumbnail_url ? String(row.thumbnail_url) : null,
        mediaUrl: row.media_url ? String(row.media_url) : null,
        mediaUrls: mediaUrls.length > 0 ? mediaUrls : undefined,
        caption: row.caption ? String(row.caption) : null,
        publishedAt: row.published_at ? String(row.published_at) : null,
        likesCount: typeof row.likes_count === "number" ? row.likes_count : null,
        commentsCount: typeof row.comments_count === "number" ? row.comments_count : null,
        viewsCount: typeof row.views_count === "number" ? row.views_count : null,
        sourceProvider: String(row.source_provider ?? ""),
      };
    });

    const topPost = posts.reduce<typeof posts[number] | null>((best, curr) => {
      if ((curr.likesCount ?? -1) > (best?.likesCount ?? -1)) return curr;
      return best;
    }, null);

    return {
      id: String(comp.id),
      username: String(comp.instagram_username ?? ""),
      displayName: String(comp.display_name ?? ""),
      profileUrl: String(comp.profile_url ?? ""),
      active: Boolean(comp.active),
      lastProvider: comp.last_provider ? String(comp.last_provider) : null,
      lastSyncedAt: comp.last_synced_at ? String(comp.last_synced_at) : null,
      lastError: comp.last_error ? String(comp.last_error) : null,
      stats: {
        postCount: posts.length,
        carouselCount: posts.filter((p) => p.isCarousel).length,
        avgLikes: avgOrNull(posts.map((p) => p.likesCount)),
        avgComments: avgOrNull(posts.map((p) => p.commentsCount)),
        avgViews: avgOrNull(posts.map((p) => p.viewsCount)),
        topPostId: topPost?.platformPostId ?? null,
      },
      posts,
    };
  });

  return {
    client: { id: client.id, name: client.name },
    competitorCount: competitors.length,
    competitors,
  };
}

function aggregateMetaRows(
  rawRows: Array<Record<string, unknown>>,
) {
  const rows = rawRows.map((r) => {
    const parsed = parseActionsSummary(r.actions as Parameters<typeof parseActionsSummary>[0]);
    return {
      metric_date: String(r.metric_date),
      spend: Number(r.spend ?? 0),
      currency: String(r.currency ?? "ARS"),
      impressions: Number(r.impressions ?? 0),
      reach: Number(r.reach ?? 0),
      clicks: Number(r.clicks ?? 0),
      results: Number(r.results ?? parsed.results ?? 0),
      purchases: parsed.purchases,
      frequency: r.frequency != null ? Number(r.frequency) : null,
      roas: r.roas != null ? Number(r.roas) : null,
      purchase_value: r.purchase_value != null ? Number(r.purchase_value) : null,
    };
  });

  const totals = rows.reduce(
    (acc, r) => {
      acc.spend += r.spend;
      acc.impressions += r.impressions;
      acc.reach += r.reach;
      acc.clicks += r.clicks;
      acc.results += r.results;
      acc.purchases += r.purchases;
      if (r.purchase_value != null) acc.purchaseValue += r.purchase_value;
      if (r.frequency != null && r.impressions > 0) {
        acc.freqWeighted += r.frequency * r.impressions;
        acc.freqWeight += r.impressions;
      }
      return acc;
    },
    {
      spend: 0,
      impressions: 0,
      reach: 0,
      clicks: 0,
      results: 0,
      purchases: 0,
      purchaseValue: 0,
      freqWeighted: 0,
      freqWeight: 0,
    },
  );

  const avgFrequency = totals.freqWeight > 0 ? totals.freqWeighted / totals.freqWeight : null;
  const ctrPct = totals.impressions > 0 ? (totals.clicks / totals.impressions) * 100 : null;
  const cpc = totals.clicks > 0 ? totals.spend / totals.clicks : null;
  const cpm = totals.impressions > 0 ? (totals.spend / totals.impressions) * 1000 : null;
  const metaReportedRoas =
    totals.spend > 0 && totals.purchaseValue > 0 ? totals.purchaseValue / totals.spend : null;

  const summary: PeriodSummaryMetrics = {
    spend: roundOrNull(totals.spend) ?? 0,
    impressions: totals.impressions,
    reach: totals.reach,
    clicks: totals.clicks,
    ctrPct: roundOrNull(ctrPct),
    cpc: roundOrNull(cpc),
    cpm: roundOrNull(cpm),
    avgFrequency: roundOrNull(avgFrequency),
    results: roundOrNull(totals.results) ?? 0,
    metaPurchases: roundOrNull(totals.purchases) ?? 0,
    metaPurchaseValue: totals.purchaseValue > 0 ? roundOrNull(totals.purchaseValue) : null,
    metaReportedRoas: roundOrNull(metaReportedRoas),
  };

  return {
    rows,
    totals,
    currency: rows[rows.length - 1]?.currency ?? "ARS",
    summary,
  };
}

export async function handleGetClientMetaAlerts(
  db: AdminDb,
  client: FlavorClientRecord,
  args: Record<string, unknown>,
) {
  const { primary, compare } = resolveDateWindows(args);
  const { from: fromDate, to: toDate, days } = primary;
  const changesLimit = asClampedInt(args.changesLimit, 20, 1, 50);
  const estimatedAvgTicket = asPositiveNumber(args.estimatedAvgTicket);

  const [
    linksRes,
    metaRes,
    changesRes,
    entitiesRes,
    storeLinkRes,
    storeDailyRes,
    compareMetaRes,
    compareStoreRes,
  ] = await Promise.all([
    db
      .from("client_ad_account_links")
      .select(
        "id, external_account_id, name, last_synced_at, last_error, account_health, meta_alerts, placement_insights, placement_synced_at",
      )
      .eq("client_id", client.id)
      .eq("flavor_id", client.flavor_id)
      .eq("source", "meta")
      .eq("active", true),
    db
      .from("client_ad_metrics_daily")
      .select(
        "metric_date, spend, currency, impressions, reach, clicks, ctr, cpc, cpm, results, actions, frequency, roas, purchase_value",
      )
      .eq("client_id", client.id)
      .eq("flavor_id", client.flavor_id)
      .eq("source", "meta")
      .gte("metric_date", fromDate)
      .lte("metric_date", toDate)
      .order("metric_date", { ascending: true }),
    db
      .from("client_ad_structure_changes")
      .select(
        "sync_date, occurred_at, synced_at, change_kind, entity_level, entity_name, changed_fields, field_diffs, actor_name",
      )
      .eq("client_id", client.id)
      .eq("flavor_id", client.flavor_id)
      .eq("source", "meta")
      .order("sync_date", { ascending: false })
      .order("occurred_at", { ascending: false })
      .limit(changesLimit),
    db
      .from("client_ad_entity_metrics_daily")
      .select("entity_id, spend, impressions, clicks, purchases, roas, currency")
      .eq("client_id", client.id)
      .eq("flavor_id", client.flavor_id)
      .eq("source", "meta")
      .eq("entity_level", "ad")
      .gte("metric_date", fromDate)
      .lte("metric_date", toDate),
    db
      .from("client_store_links")
      .select("source, store_name, last_synced_at, last_error")
      .eq("client_id", client.id)
      .eq("flavor_id", client.flavor_id)
      .maybeSingle(),
    db
      .from("client_tiendanube_metrics_daily")
      .select("day, orders_count, gross_sales, shipping_total, currency")
      .eq("client_id", client.id)
      .eq("flavor_id", client.flavor_id)
      .gte("day", fromDate)
      .lte("day", toDate)
      .order("day", { ascending: true }),
    compare
      ? db
          .from("client_ad_metrics_daily")
          .select(
            "metric_date, spend, currency, impressions, reach, clicks, ctr, cpc, cpm, results, actions, frequency, roas, purchase_value",
          )
          .eq("client_id", client.id)
          .eq("flavor_id", client.flavor_id)
          .eq("source", "meta")
          .gte("metric_date", compare.from)
          .lte("metric_date", compare.to)
          .order("metric_date", { ascending: true })
      : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
    compare
      ? db
          .from("client_tiendanube_metrics_daily")
          .select("day, orders_count, gross_sales, shipping_total, currency")
          .eq("client_id", client.id)
          .eq("flavor_id", client.flavor_id)
          .gte("day", compare.from)
          .lte("day", compare.to)
          .order("day", { ascending: true })
      : Promise.resolve({ data: [] as Array<Record<string, unknown>> }),
  ]);

  const links = linksRes.data ?? [];
  const agg = aggregateMetaRows((metaRes.data ?? []) as Array<Record<string, unknown>>);
  const metaRows = agg.rows;
  const totals = agg.totals;
  const currency = agg.currency;
  const metaReportedRoas = agg.summary.metaReportedRoas;
  const trend = computeHalfWindowTrend(metaRows);

  const alerts: Array<{ severity: "critical" | "warning" | "info"; kind: string; title: string; detail: string }> = [];
  if (links.length === 0) {
    alerts.push({
      severity: "info",
      kind: "meta_not_linked",
      title: "Cuenta de Meta Ads no vinculada",
      detail: "No hay cuenta publicitaria activa en Companion para este cliente; no inventar métricas de pauta.",
    });
  }
  for (const link of links) {
    if (link.last_error) {
      alerts.push({
        severity: "warning",
        kind: "meta_sync_error",
        title: `Error de sincronización en ${link.name || link.external_account_id}`,
        detail: String(link.last_error),
      });
    }
  }
  if (trend?.fatigueFlag) {
    alerts.push({
      severity: "warning",
      kind: "fatigue",
      title: "Posible fatiga creativa en la segunda mitad del período",
      detail: `Frecuencia ~${trend.secondHalf.avgFrequency} y CTR ${trend.deltas.ctrPct}% respecto a la primera mitad.`,
    });
  }
  if (links.length > 0 && metaRows.length > 0 && totals.spend === 0) {
    alerts.push({
      severity: "warning",
      kind: "zero_spend",
      title: "Sin gasto publicitario registrado en el período",
      detail: `Ventana ${fromDate} a ${toDate} con gasto 0.`,
    });
  }

  const recentChanges = changesRes.data ?? [];
  const deactivatedRecent = recentChanges.filter((c) => c.change_kind === "deactivated").length;
  if (deactivatedRecent >= 3) {
    alerts.push({
      severity: "critical",
      kind: "mass_deactivation",
      title: `Múltiples desactivaciones recientes (${deactivatedRecent})`,
      detail: "Se detectaron varias campañas, conjuntos o anuncios desactivados en el historial reciente.",
    });
  }

  // Cruce con Tiendanube si está conectada; si no, lo informa honestamente.
  const storeLink = storeLinkRes.data;
  const storeRows = (storeDailyRes.data ?? []).map((r) => ({
    day: String(r.day),
    ordersCount: Number(r.orders_count ?? 0),
    grossSales: Number(r.gross_sales ?? 0),
    shippingTotal: Number(r.shipping_total ?? 0),
    currency: String(r.currency ?? "ARS"),
  }));
  const storeConnected = Boolean(storeLink);

  let roasSummary: Record<string, unknown>;
  if (storeConnected && storeRows.length > 0) {
    const computed = computeWebMetaRoas({
      webDaily: storeRows,
      metaDaily: metaRows.map((r) => ({
        metric_date: r.metric_date,
        spend: r.spend,
        roas: r.roas,
        purchase_value: r.purchase_value,
        purchases: r.purchases,
        clicks: r.clicks,
      })),
    });
    roasSummary = {
      source: "tiendanube_verified",
      storeConnected: true,
      storeName: storeLink?.store_name ?? "",
      estimated: false,
      webRevenue: roundOrNull(computed.webRevenue),
      webOrders: computed.webOrders,
      avgTicket: roundOrNull(computed.avgTicket),
      realRoas: roundOrNull(computed.realRoas),
      metaReportedRoas: roundOrNull(computed.metaReportedRoas),
      attributionGapPct: roundOrNull(computed.attributionGapPct),
      realCpa: roundOrNull(computed.realCpa),
      adSpendSharePct: roundOrNull(computed.adSpendSharePct),
    };
  } else {
    alerts.push({
      severity: "info",
      kind: "store_not_linked",
      title: "Tienda online no conectada",
      detail:
        "No hay Tiendanube/e-commerce conectado en Companion. Cualquier cálculo de ROAS sin valor real de tienda se etiqueta explícitamente como estimación.",
    });

    const cachedBenchmark = readCachedCatalogBenchmark(client.dossier);
    const ticketUsed = estimatedAvgTicket ?? cachedBenchmark?.stats?.medianPrice ?? null;
    const ticketSource =
      estimatedAvgTicket != null
        ? "manual_override"
        : cachedBenchmark?.stats?.medianPrice != null
          ? "catalog_benchmark_median"
          : "none";

    const attrCtx = await buildAttributionContext(db, client);
    const attributionEfficiency = computeAttributionEfficiency({
      ...attrCtx,
      hasMetaLink: links.length > 0,
    });

    roasSummary = {
      source: storeConnected ? "tiendanube_no_data" : "meta_only",
      storeConnected,
      estimated: ticketUsed != null && totals.purchases > 0,
      metaReportedRoas: roundOrNull(metaReportedRoas),
      ticketSource,
      attributionEfficiency,
      ...(cachedBenchmark?.stats
        ? {
            catalogBenchmark: {
              platform: cachedBenchmark.platform,
              medianPrice: cachedBenchmark.stats.medianPrice,
              avgPrice: cachedBenchmark.stats.avgPrice,
              sampleSize: cachedBenchmark.stats.sampleSize,
              currency: cachedBenchmark.stats.currency,
              scrapedAt: cachedBenchmark.scrapedAt,
            },
          }
        : {}),
      ...(ticketUsed != null
        ? {
            estimatedRoasAnalysis: computeEstimatedRoasBand({
              metaSpend: totals.spend,
              metaPurchases: totals.purchases,
              ticketPrice: ticketUsed,
              efficiency: attributionEfficiency,
            }),
          }
        : client.website_url
          ? {
              catalogBenchmarkHint:
                "Todavía no hay benchmark de precios del catálogo guardado. Llamá a `estimate_client_ecommerce_ticket` para relevar precios públicos y calcular el ROAS estimado con eficacia.",
            }
          : {}),
    };
  }

  // Top anuncios del período agregados por entity_id.
  const adMap = new Map<
    string,
    { entityId: string; spend: number; impressions: number; clicks: number; purchases: number; roasW: number; roasSpend: number; currency: string }
  >();
  for (const row of entitiesRes.data ?? []) {
    const id = String(row.entity_id ?? "");
    if (!id) continue;
    const spend = Number(row.spend ?? 0);
    const curr = adMap.get(id) ?? {
      entityId: id,
      spend: 0,
      impressions: 0,
      clicks: 0,
      purchases: 0,
      roasW: 0,
      roasSpend: 0,
      currency: String(row.currency ?? currency),
    };
    curr.spend += spend;
    curr.impressions += Number(row.impressions ?? 0);
    curr.clicks += Number(row.clicks ?? 0);
    curr.purchases += Number(row.purchases ?? 0);
    if (row.roas != null && spend > 0) {
      curr.roasW += Number(row.roas) * spend;
      curr.roasSpend += spend;
    }
    adMap.set(id, curr);
  }
  const topAds = [...adMap.values()]
    .sort((a, b) => b.spend - a.spend)
    .slice(0, 10)
    .map((a) => ({
      entityId: a.entityId,
      spend: roundOrNull(a.spend),
      currency: a.currency,
      impressions: a.impressions,
      clicks: a.clicks,
      ctrPct: a.impressions > 0 ? roundOrNull((a.clicks / a.impressions) * 100) : null,
      purchases: roundOrNull(a.purchases),
      roas: a.roasSpend > 0 ? roundOrNull(a.roasW / a.roasSpend) : null,
    }));

  // Comparativa período vs. período (ej. mes vs. mes anterior o rangos personalizados).
  let comparison: Record<string, unknown> | null = null;
  if (compare) {
    const cmpAgg = aggregateMetaRows(
      (compareMetaRes.data ?? []) as Array<Record<string, unknown>>,
    );
    const cmpStoreRows = (compareStoreRes.data ?? []).map((r) => ({
      day: String(r.day),
      ordersCount: Number(r.orders_count ?? 0),
      grossSales: Number(r.gross_sales ?? 0),
      shippingTotal: Number(r.shipping_total ?? 0),
      currency: String(r.currency ?? "ARS"),
    }));
    const primaryStoreRev =
      storeConnected && storeRows.length > 0
        ? computeWebMetaRoas({
            webDaily: storeRows,
            metaDaily: metaRows.map((r) => ({
              metric_date: r.metric_date,
              spend: r.spend,
              roas: r.roas,
              purchase_value: r.purchase_value,
              purchases: r.purchases,
              clicks: r.clicks,
            })),
          })
        : null;
    const cmpStoreRev =
      storeConnected && cmpStoreRows.length > 0
        ? computeWebMetaRoas({
            webDaily: cmpStoreRows,
            metaDaily: cmpAgg.rows.map((r) => ({
              metric_date: r.metric_date,
              spend: r.spend,
              roas: r.roas,
              purchase_value: r.purchase_value,
              purchases: r.purchases,
              clicks: r.clicks,
            })),
          })
        : null;

    comparison = {
      period: {
        from: compare.from,
        to: compare.to,
        days: compare.days,
        label: compare.label,
        daysWithMetaData: cmpAgg.rows.length,
      },
      metrics: {
        currency: cmpAgg.currency,
        ...cmpAgg.summary,
      },
      deltasPct: buildMetricsComparison(agg.summary, cmpAgg.summary),
      ...(primaryStoreRev && cmpStoreRev
        ? {
            storeComparison: {
              compareWebRevenue: roundOrNull(cmpStoreRev.webRevenue),
              compareWebOrders: cmpStoreRev.webOrders,
              compareRealRoas: roundOrNull(cmpStoreRev.realRoas),
              webRevenueDeltaPct: pctDelta(cmpStoreRev.webRevenue, primaryStoreRev.webRevenue),
              webOrdersDeltaPct: pctDelta(cmpStoreRev.webOrders, primaryStoreRev.webOrders),
              realRoasDeltaPct: pctDelta(cmpStoreRev.realRoas, primaryStoreRev.realRoas),
            },
          }
        : {}),
    };
  }

  const dossierObj =
    client.dossier && typeof client.dossier === "object"
      ? (client.dossier as Record<string, unknown>)
      : {};
  const activeCampaigns = Array.isArray(dossierObj.activeCampaigns)
    ? dossierObj.activeCampaigns.slice(0, 25)
    : [];

  const metaOfficialAlerts = links.flatMap((l) =>
    Array.isArray(l.meta_alerts) ? l.meta_alerts : [],
  );
  const placements = links.flatMap((l) =>
    Array.isArray(l.placement_insights) ? l.placement_insights.slice(0, 10) : [],
  );

  return {
    client: { id: client.id, name: client.name },
    period: { from: fromDate, to: toDate, days, label: primary.label, daysWithMetaData: metaRows.length },
    connectedMetaAccounts: links.map((l) => ({
      externalAccountId: l.external_account_id,
      name: l.name,
      lastSyncedAt: l.last_synced_at,
      lastError: l.last_error,
      accountHealth: formatAccountHealthSnapshot(
        l.account_health as RawMetaAccountHealth | null,
      ),
      placementSyncedAt: l.placement_synced_at ?? null,
    })),
    metrics: {
      currency,
      ...agg.summary,
    },
    trend,
    comparison,
    roasSummary,
    alerts,
    metaOfficialAlerts,
    activeCampaigns,
    placements,
    topAds,
    recentChanges,
  };
}
