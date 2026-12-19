import type { OrganicMediaItem } from "@/lib/meta/organicMediaGraph";

const ACTOR_SLUG = "apify~instagram-scraper";
const DEFAULT_WAIT_SECS = 90;

export type ApifyInstagramStoryItem = {
  id: string;
  media_type: "STORY";
  permalink?: string;
  thumbnail_url?: string;
  media_url?: string;
  timestamp?: string;
  caption?: string;
};

export type ApifyInstagramOrganicResult = {
  method: "apify";
  actor: string;
  posts: OrganicMediaItem[];
  stories: ApifyInstagramStoryItem[];
  storiesNote?: string;
  hints: string[];
};

type ApifyRow = Record<string, unknown>;

function apifyToken(): string {
  const token =
    process.env.APIFY_API_TOKEN?.trim() || process.env.APIFY_TOKEN?.trim() || "";
  return token;
}

function isApifyErrorRow(row: ApifyRow): boolean {
  return Boolean(row.error || row.errorDescription);
}

async function runActorSyncDatasetItems(input: Record<string, unknown>): Promise<ApifyRow[]> {
  const token = apifyToken();
  if (!token) {
    throw new Error("Falta APIFY_API_TOKEN en el servidor.");
  }

  const waitSecs = Math.min(
    120,
    Math.max(30, Number(process.env.APIFY_INSTAGRAM_WAIT_SECS ?? DEFAULT_WAIT_SECS) || DEFAULT_WAIT_SECS),
  );

  const url = new URL(`https://api.apify.com/v2/acts/${ACTOR_SLUG}/run-sync-get-dataset-items`);
  url.searchParams.set("token", token);
  url.searchParams.set("timeout", String(waitSecs));
  url.searchParams.set("memory", "1024");

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    cache: "no-store",
  });

  const bodyText = await res.text();
  if (!res.ok) {
    let detail = bodyText.slice(0, 400);
    try {
      const parsed = JSON.parse(bodyText) as { error?: { message?: string } };
      detail = parsed.error?.message ?? detail;
    } catch {
      /* keep slice */
    }
    throw new Error(`Apify respondió ${res.status}: ${detail}`);
  }

  const data = JSON.parse(bodyText) as unknown;
  if (!Array.isArray(data)) return [];
  return data as ApifyRow[];
}

export function mapApifyPostRow(row: ApifyRow): OrganicMediaItem | null {
  if (isApifyErrorRow(row)) return null;

  const id = String(row.id ?? row.shortCode ?? "");
  if (!id) return null;

  const type = String(row.type ?? row.productType ?? "POST");
  const displayUrl = typeof row.displayUrl === "string" ? row.displayUrl : undefined;
  const videoUrl = typeof row.videoUrl === "string" ? row.videoUrl : undefined;

  return {
    id,
    media_type: type,
    permalink: typeof row.url === "string" ? row.url : undefined,
    thumbnail_url: displayUrl,
    media_url: videoUrl ?? displayUrl,
    timestamp: typeof row.timestamp === "string" ? row.timestamp : undefined,
    caption: typeof row.caption === "string" ? row.caption : undefined,
  };
}

export function mapApifyStoryRow(row: ApifyRow): ApifyInstagramStoryItem | null {
  if (isApifyErrorRow(row)) return null;

  const id = String(row.id ?? row.shortCode ?? "");
  if (!id) return null;

  const displayUrl = typeof row.displayUrl === "string" ? row.displayUrl : undefined;
  const videoUrl = typeof row.videoUrl === "string" ? row.videoUrl : undefined;

  return {
    id,
    media_type: "STORY",
    permalink: typeof row.url === "string" ? row.url : undefined,
    thumbnail_url: displayUrl,
    media_url: videoUrl ?? displayUrl,
    timestamp: typeof row.timestamp === "string" ? row.timestamp : undefined,
    caption: typeof row.caption === "string" ? row.caption : undefined,
  };
}

export async function fetchInstagramOrganicViaApify(
  profileUrl: string,
  options: { postsLimit?: number; includeStories?: boolean } = {},
): Promise<ApifyInstagramOrganicResult> {
  const postsLimit = Math.min(12, Math.max(1, options.postsLimit ?? 4));
  const includeStories = options.includeStories !== false;
  const hints: string[] = [];

  const postRows = await runActorSyncDatasetItems({
    directUrls: [profileUrl],
    resultsType: "posts",
    resultsLimit: postsLimit,
  });

  const posts = postRows
    .map(mapApifyPostRow)
    .filter((item): item is OrganicMediaItem => item !== null);

  if (posts.length === 0) {
    const err = postRows.find(isApifyErrorRow);
    if (err?.errorDescription) hints.push(String(err.errorDescription));
    else if (err?.error) hints.push(String(err.error));
  }

  let stories: ApifyInstagramStoryItem[] = [];
  let storiesNote: string | undefined;

  if (includeStories) {
    try {
      const storyRows = await runActorSyncDatasetItems({
        directUrls: [profileUrl],
        resultsType: "stories",
        resultsLimit: 10,
      });
      stories = storyRows
        .map(mapApifyStoryRow)
        .filter((item): item is ApifyInstagramStoryItem => item !== null);

      const storyErr = storyRows.find(isApifyErrorRow);
      if (stories.length === 0) {
        storiesNote =
          storyErr?.errorDescription === "Empty or private data for provided input"
            ? "No hay historias visibles ahora (caducan en 24 h o requieren sesión)."
            : storyErr?.errorDescription
              ? String(storyErr.errorDescription)
              : "Sin historias activas en este momento.";
      }
    } catch (e) {
      storiesNote =
        e instanceof Error
          ? e.message
          : "No se pudieron consultar historias (Apify).";
    }
  }

  return {
    method: "apify",
    actor: "apify/instagram-scraper",
    posts,
    stories,
    storiesNote,
    hints,
  };
}

export function apifyInstagramConfigured(): boolean {
  return Boolean(apifyToken());
}