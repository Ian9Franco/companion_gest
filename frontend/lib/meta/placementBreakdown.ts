import type { MetaPlacementInsightRow } from "@/lib/meta/accountGraph";
import { parseActionsSummary } from "@/lib/meta/graph";

export type StoredPlacementRow = {
  key: string;
  label: string;
  publisher_platform: string;
  platform_position: string;
  spend: number;
  impressions: number;
  clicks: number;
  ctr: number;
  results: number;
};

const PLATFORM_LABELS: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  messenger: "Messenger",
  audience_network: "Audience Network",
};

const POSITION_LABELS: Record<string, string> = {
  feed: "Feed",
  story: "Stories",
  reels: "Reels",
  instagram_reels: "Reels",
  instagram_story: "Stories",
  instagram_explore: "Explorar",
  facebook_reels: "Reels",
  facebook_stories: "Stories",
  marketplace: "Marketplace",
  video_feeds: "Video",
  search: "Búsqueda",
};

export function placementLabel(platform?: string, position?: string): string {
  const p = (platform ?? "unknown").toLowerCase();
  const pos = (position ?? "").toLowerCase();
  const plat = PLATFORM_LABELS[p] ?? platform ?? "?";
  const posLabel = POSITION_LABELS[pos] ?? position?.replace(/_/g, " ") ?? "—";
  return `${plat} · ${posLabel}`;
}

export function normalizePlacementInsights(
  rows: MetaPlacementInsightRow[],
): StoredPlacementRow[] {
  const map = new Map<string, StoredPlacementRow>();

  for (const row of rows) {
    const publisher = (row.publisher_platform ?? "unknown").toLowerCase();
    const position = (row.platform_position ?? "unknown").toLowerCase();
    const key = `${publisher}:${position}`;
    const prev = map.get(key) ?? {
      key,
      label: placementLabel(row.publisher_platform, row.platform_position),
      publisher_platform: publisher,
      platform_position: position,
      spend: 0,
      impressions: 0,
      clicks: 0,
      ctr: 0,
      results: 0,
    };
    prev.spend += Number(row.spend ?? 0);
    prev.impressions += Number(row.impressions ?? 0);
    prev.clicks += Number(row.clicks ?? 0);
    prev.results += parseActionsSummary(row.actions).results;
    map.set(key, prev);
  }

  return [...map.values()]
    .map((r) => ({
      ...r,
      ctr: r.impressions > 0 ? (r.clicks / r.impressions) * 100 : 0,
    }))
    .sort((a, b) => b.spend - a.spend);
}