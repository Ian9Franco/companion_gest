import {
  normalizeHandle,
  profileUrlForHandle,
  type InstagramProvider,
  type NormalizedInstagramPost,
  type NormalizedInstagramProfile,
  type ProviderCallResult,
} from "@/lib/instagram-providers/types";

type RawRow = Record<string, unknown>;

const DEFAULT_BASE_URL = "https://api.brightdata.com/datasets/v3";
const DEFAULT_POSTS_LIMIT = 12;
const DEFAULT_WAIT_SECS = 90;
const POLL_INTERVAL_MS = 3000;

function apiKey(): string {
  return process.env.BRIGHT_DATA_API_KEY?.trim() || "";
}

function postsDatasetId(): string {
  return process.env.BRIGHT_DATA_INSTAGRAM_POSTS_DATASET_ID?.trim() || "";
}

function profilesDatasetId(): string {
  return process.env.BRIGHT_DATA_INSTAGRAM_PROFILES_DATASET_ID?.trim() || "";
}

function baseUrl(): string {
  return (process.env.BRIGHT_DATA_BASE_URL?.trim() || DEFAULT_BASE_URL).replace(/\/+$/, "");
}

function waitSecs(): number {
  const raw = Number(process.env.BRIGHT_DATA_WAIT_SECS ?? DEFAULT_WAIT_SECS);
  return Math.min(180, Math.max(15, Number.isFinite(raw) ? raw : DEFAULT_WAIT_SECS));
}

function monthlyQuota(): number {
  const raw = Number(process.env.BRIGHT_DATA_MONTHLY_QUOTA ?? 5000);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 5000;
}

function asOptionalNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function asOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

function extractBrightDataMediaUrls(row: RawRow): string[] | undefined {
  const urls: string[] = [];
  const push = (val: unknown) => {
    const s = asOptionalString(val);
    if (s && !urls.includes(s)) urls.push(s);
  };

  for (const key of ["photos", "images", "videos"]) {
    const arr = row[key];
    if (Array.isArray(arr)) {
      for (const item of arr) {
        if (typeof item === "string") push(item);
        else if (item && typeof item === "object") {
          const obj = item as RawRow;
          push(obj.url ?? obj.video_url ?? obj.image_url ?? obj.display_url);
        }
      }
    }
  }

  if (Array.isArray(row.post_content)) {
    for (const item of row.post_content) {
      if (!item || typeof item !== "object") continue;
      const obj = item as RawRow;
      push(obj.url ?? obj.video_url ?? obj.image_url ?? obj.display_url);
    }
  }

  if (Array.isArray(row.child_posts)) {
    for (const item of row.child_posts) {
      if (!item || typeof item !== "object") continue;
      const obj = item as RawRow;
      push(obj.video_url ?? obj.videoUrl ?? obj.display_url ?? obj.displayUrl ?? obj.url);
    }
  }

  return urls.length > 1 ? urls : undefined;
}

export function mapBrightDataPostRow(row: RawRow): NormalizedInstagramPost | null {
  if (row.error || row.error_code) return null;

  const platformPostId = String(
    row.post_id ?? row.id ?? row.shortcode ?? row.shortCode ?? "",
  ).trim();
  if (!platformPostId) return null;

  const mediaType = String(
    row.content_type ?? row.media_type ?? row.type ?? "POST",
  ).toUpperCase();

  const thumbnailUrl = asOptionalString(row.thumbnail ?? row.display_url ?? row.displayUrl);
  const videoUrl = asOptionalString(row.video_url ?? row.videoUrl);
  const permalink = asOptionalString(row.url ?? row.permalink);
  const mediaUrls = extractBrightDataMediaUrls(row);

  return {
    platformPostId,
    mediaType,
    permalink,
    thumbnailUrl,
    mediaUrl: videoUrl ?? thumbnailUrl,
    mediaUrls,
    caption: asOptionalString(row.description ?? row.caption),
    publishedAt: asOptionalString(row.date_posted ?? row.timestamp ?? row.taken_at),
    likesCount: asOptionalNumber(row.likes ?? row.likes_count ?? row.likesCount),
    commentsCount: asOptionalNumber(row.num_comments ?? row.comments_count ?? row.commentsCount),
    viewsCount: asOptionalNumber(row.video_view_count ?? row.video_play_count ?? row.views_count),
    sourceProvider: "bright_data",
    rawMetadata: {
      shortcode: row.shortcode ?? row.shortCode ?? null,
      is_paid_partnership: row.is_paid_partnership ?? null,
    },
  };
}

export function mapBrightDataProfileRow(
  row: RawRow,
  fallbackUsername: string,
): NormalizedInstagramProfile {
  const username = normalizeHandle(
    String(row.account ?? row.username ?? fallbackUsername),
  );
  return {
    username,
    fullName: asOptionalString(row.full_name ?? row.profile_name ?? row.fullName),
    biography: asOptionalString(row.biography ?? row.bio),
    followersCount: asOptionalNumber(row.followers ?? row.followers_count),
    followingCount: asOptionalNumber(row.following ?? row.following_count),
    postsCount: asOptionalNumber(row.posts_count ?? row.posts),
    isPrivate: typeof row.is_private === "boolean" ? row.is_private : undefined,
    isVerified: typeof row.is_verified === "boolean" ? row.is_verified : undefined,
    avatarUrl: asOptionalString(row.profile_image_link ?? row.profile_pic_url),
    profileUrl: profileUrlForHandle(username),
    sourceProvider: "bright_data",
  };
}

function parseRowsFromPayload(payload: unknown): RawRow[] {
  if (Array.isArray(payload)) {
    return payload.filter((r): r is RawRow => Boolean(r && typeof r === "object"));
  }
  return [];
}

async function pollSnapshot(snapshotId: string, token: string): Promise<RawRow[]> {
  const deadline = Date.now() + waitSecs() * 1000;
  const url = `${baseUrl()}/snapshot/${encodeURIComponent(snapshotId)}?format=json`;

  while (Date.now() < deadline) {
    const res = await fetch(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });

    if (res.status === 200) {
      const data = (await res.json()) as unknown;
      return parseRowsFromPayload(data);
    }

    if (res.status !== 202) {
      const text = await res.text();
      throw new Error(`Bright Data snapshot ${snapshotId} respondió ${res.status}: ${text.slice(0, 300)}`);
    }

    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }

  throw new Error(`Bright Data snapshot ${snapshotId} excedió el timeout de ${waitSecs()}s.`);
}

async function scrapeDataset(
  datasetId: string,
  body: RawRow[],
  extraQueryParams: Record<string, string> = {},
): Promise<RawRow[]> {
  const token = apiKey();
  if (!token) throw new Error("Falta BRIGHT_DATA_API_KEY en el servidor.");
  if (!datasetId) throw new Error("Falta el dataset ID de Bright Data en el servidor.");

  const url = new URL(`${baseUrl()}/scrape`);
  url.searchParams.set("dataset_id", datasetId);
  url.searchParams.set("notify", "false");
  url.searchParams.set("include_errors", "true");
  for (const [k, v] of Object.entries(extraQueryParams)) {
    url.searchParams.set(k, v);
  }

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ input: body }),
    cache: "no-store",
  });

  if (res.status === 202) {
    const pending = (await res.json()) as { snapshot_id?: string };
    if (!pending.snapshot_id) {
      throw new Error("Bright Data devolvió 202 sin snapshot_id.");
    }
    return pollSnapshot(pending.snapshot_id, token);
  }

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Bright Data respondió ${res.status}: ${text.slice(0, 300)}`);
  }

  const parsed = JSON.parse(text) as unknown;
  return parseRowsFromPayload(parsed);
}

export class BrightDataInstagramProvider implements InstagramProvider {
  readonly name = "bright_data" as const;
  readonly unitType = "records" as const;
  readonly defaultMonthlyQuota = monthlyQuota();

  isConfigured(): boolean {
    return Boolean(apiKey() && postsDatasetId());
  }

  async getProfile(
    username: string,
  ): Promise<ProviderCallResult<NormalizedInstagramProfile>> {
    const handle = normalizeHandle(username);
    const datasetId = profilesDatasetId();
    if (!datasetId) {
      throw new Error("Falta BRIGHT_DATA_INSTAGRAM_PROFILES_DATASET_ID en el servidor.");
    }

    const rows = await scrapeDataset(datasetId, [{ url: profileUrlForHandle(handle) }]);
    const first = rows.find((r) => !r.error && !r.error_code);
    if (!first) {
      const err = rows[0]?.error ?? "sin datos";
      throw new Error(`Bright Data no devolvió perfil para @${handle}: ${String(err)}`);
    }

    return {
      data: mapBrightDataProfileRow(first, handle),
      unitsConsumed: Math.max(1, rows.length),
      unitType: this.unitType,
      itemsReturned: 1,
    };
  }

  async getPosts(
    username: string,
    options: { limit?: number } = {},
  ): Promise<ProviderCallResult<NormalizedInstagramPost[]>> {
    const handle = normalizeHandle(username);
    const limit = Math.min(30, Math.max(1, options.limit ?? DEFAULT_POSTS_LIMIT));

    const rows = await scrapeDataset(
      postsDatasetId(),
      [
        {
          url: profileUrlForHandle(handle),
          num_of_posts: limit,
          post_type: "",
        },
      ],
      {
        type: "discover_new",
        discover_by: "url",
      },
    );

    const posts = rows
      .map(mapBrightDataPostRow)
      .filter((item): item is NormalizedInstagramPost => item !== null)
      .slice(0, limit);

    return {
      data: posts,
      unitsConsumed: rows.length,
      unitType: this.unitType,
      itemsReturned: posts.length,
    };
  }
}
