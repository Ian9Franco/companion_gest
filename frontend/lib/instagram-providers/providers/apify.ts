import {
  apifyInstagramConfigured,
  fetchInstagramOrganicViaApify,
} from "@/lib/apify/instagramOrganic";
import {
  normalizeHandle,
  profileUrlForHandle,
  type InstagramProvider,
  type NormalizedInstagramPost,
  type NormalizedInstagramProfile,
  type ProviderCallResult,
} from "@/lib/instagram-providers/types";

const DEFAULT_POSTS_LIMIT = 12;

function monthlyQuotaMicros(): number {
  const usd = Number(process.env.APIFY_MONTHLY_QUOTA_USD ?? 5);
  const safeUsd = Number.isFinite(usd) && usd > 0 ? usd : 5;
  return Math.round(safeUsd * 1_000_000);
}

/** Estimación conservadora por corrida de posts en fallback Apify (en micro-USD). */
function estimatedCostPerPostsCallMicros(): number {
  const usd = Number(process.env.APIFY_EST_POSTS_CALL_USD ?? 0.02);
  const safeUsd = Number.isFinite(usd) && usd >= 0 ? usd : 0.02;
  return Math.round(safeUsd * 1_000_000);
}

export class ApifyInstagramProvider implements InstagramProvider {
  readonly name = "apify" as const;
  readonly unitType = "usd_micros" as const;
  readonly defaultMonthlyQuota = monthlyQuotaMicros();

  isConfigured(): boolean {
    return apifyInstagramConfigured();
  }

  async getProfile(
    username: string,
  ): Promise<ProviderCallResult<NormalizedInstagramProfile>> {
    const handle = normalizeHandle(username);
    // El actor actual de Apify no siempre requiere llamada separada para perfil;
    // devolvemos ficha base verificando que la integración esté configurada.
    if (!this.isConfigured()) {
      throw new Error("Falta APIFY_API_TOKEN en el servidor.");
    }
    return {
      data: {
        username: handle,
        profileUrl: profileUrlForHandle(handle),
        sourceProvider: "apify",
      },
      unitsConsumed: 0,
      unitType: this.unitType,
      itemsReturned: 1,
    };
  }

  async getPosts(
    username: string,
    options: { limit?: number } = {},
  ): Promise<ProviderCallResult<NormalizedInstagramPost[]>> {
    const handle = normalizeHandle(username);
    const limit = Math.min(12, Math.max(1, options.limit ?? DEFAULT_POSTS_LIMIT));
    const result = await fetchInstagramOrganicViaApify(profileUrlForHandle(handle), {
      postsLimit: limit,
      includeStories: false,
    });

    const posts: NormalizedInstagramPost[] = result.posts.map((p) => ({
      platformPostId: p.id,
      mediaType: String(p.media_type ?? "POST").toUpperCase(),
      permalink: p.permalink,
      thumbnailUrl: p.thumbnail_url,
      mediaUrl: p.media_url,
      mediaUrls: p.media_urls,
      caption: p.caption,
      publishedAt: p.timestamp,
      likesCount: p.like_count,
      commentsCount: p.comments_count,
      sourceProvider: "apify",
    }));

    return {
      data: posts,
      unitsConsumed: estimatedCostPerPostsCallMicros(),
      unitType: this.unitType,
      itemsReturned: posts.length,
    };
  }
}
