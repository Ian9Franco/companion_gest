import { NextRequest, NextResponse } from "next/server";
import { getMetaApiVersion } from "@/lib/meta/config";
import { loadMetaCredentialState } from "@/lib/meta/credentials";
import { graphFetchObject, MetaApiError } from "@/lib/meta/graph";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";
import {
  extractMetaCreativeVideoId,
  type AdPreviewCreativeShape,
} from "@/lib/meta/adPreviewMedia";
import {
  isMetaAccountAccessError,
  isMetaTokenExpiredError,
} from "@/lib/meta/tokens";

type CreativeDetailResponse = AdPreviewCreativeShape & {
  id?: string;
  image_url?: string;
  thumbnail_url?: string;
  effective_object_story_id?: string;
  object_story_spec?: AdPreviewCreativeShape["object_story_spec"] & {
    video_data?: { video_id?: string; image_url?: string };
    link_data?: { picture?: string };
  };
};

type VideoDetailResponse = {
  source?: string;
  picture?: string;
  permalink_url?: string;
};

type AdPreviewResponse = {
  data?: Array<{ body?: string }>;
};

const ALLOWED_IFRAME_HOSTS = new Set([
  "www.facebook.com",
  "facebook.com",
  "m.facebook.com",
  "fb.com",
  "www.instagram.com",
  "instagram.com",
]);

function extractSafeIframeSrc(html?: string): string | null {
  if (!html) return null;
  const match = html.match(/src=["']([^"']+)["']/i);
  if (!match?.[1]) return null;
  const decoded = match[1]
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"');
  try {
    const parsed = new URL(decoded);
    if (parsed.protocol !== "https:") return null;
    if (!ALLOWED_IFRAME_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Devuelve media en alta resolución (1080px) y, si es video/Reel,
 * intenta primero el MP4 nativo (`source`) y si Meta lo restringe devuelve
 * únicamente el `src` HTTPS validado del iframe oficial de preview (`/{adId}/previews`).
 */
export async function GET(request: NextRequest) {
  try {
    const adIdRaw = request.nextUrl.searchParams.get("adId")?.trim() ?? "";
    const creativeIdRaw = request.nextUrl.searchParams.get("creativeId")?.trim() ?? "";
    const formatRaw = request.nextUrl.searchParams.get("format")?.trim() ?? "";

    const adId = /^\d+$/.test(adIdRaw) ? adIdRaw : null;
    const creativeId = /^\d+$/.test(creativeIdRaw) ? creativeIdRaw : null;

    if (!adId && !creativeId) {
      return NextResponse.json(
        { error: "Se requiere adId o creativeId numérico." },
        { status: 400 },
      );
    }

    const { db, flavor } = await metaFlavorMemberSession();
    const cred = await loadMetaCredentialState(db, flavor);
    if (cred.tokens.length === 0) {
      return NextResponse.json({ error: "Sin token Meta" }, { status: 503 });
    }

    const version = getMetaApiVersion();
    const creativeFields =
      "id,image_url,thumbnail_url,object_type,effective_object_story_id,object_story_spec{video_data{video_id,image_url},link_data{picture,child_attachments{video_id}}},asset_feed_spec{videos{video_id}}";

    let workingToken: string | null = null;
    let creative: CreativeDetailResponse | null = null;

    for (let i = 0; i < cred.tokens.length; i++) {
      const token = cred.tokens[i]!;
      try {
        if (creativeId) {
          const url = `https://graph.facebook.com/${version}/${creativeId}?fields=${encodeURIComponent(creativeFields)}&thumbnail_width=1080&thumbnail_height=1080`;
          creative = await graphFetchObject<CreativeDetailResponse>(url, { token });
        } else if (adId) {
          const url = `https://graph.facebook.com/${version}/${adId}?fields=${encodeURIComponent(`creative{${creativeFields}}`)}&thumbnail_width=1080&thumbnail_height=1080`;
          const adRes = await graphFetchObject<{ creative?: CreativeDetailResponse }>(
            url,
            { token },
          );
          creative = adRes.creative ?? null;
        }
        workingToken = token;
        break;
      } catch (e) {
        if (
          e instanceof MetaApiError &&
          i < cred.tokens.length - 1 &&
          (isMetaTokenExpiredError(e.code) ||
            isMetaAccountAccessError(e.code, e.subcode))
        ) {
          continue;
        }
        if (i === cred.tokens.length - 1) {
          return NextResponse.json(
            {
              imageUrl: null,
              videoUrl: null,
              embedIframeSrc: null,
              permalinkUrl: null,
            },
            { status: 200 },
          );
        }
      }
    }

    let imageUrl =
      creative?.image_url ||
      creative?.object_story_spec?.video_data?.image_url ||
      creative?.thumbnail_url ||
      creative?.object_story_spec?.link_data?.picture ||
      null;

    const videoId = extractMetaCreativeVideoId(creative);
    let videoUrl: string | null = null;
    let permalinkUrl: string | null = null;
    let embedIframeSrc: string | null = null;

    if (videoId && workingToken) {
      try {
        const videoRes = await graphFetchObject<VideoDetailResponse>(
          `https://graph.facebook.com/${version}/${videoId}?fields=${encodeURIComponent("source,picture,permalink_url")}`,
          { token: workingToken },
        );
        if (videoRes.source) videoUrl = videoRes.source;
        if (!imageUrl && videoRes.picture) imageUrl = videoRes.picture;
        if (videoRes.permalink_url) {
          permalinkUrl = videoRes.permalink_url.startsWith("http")
            ? videoRes.permalink_url
            : `https://www.facebook.com${videoRes.permalink_url}`;
        }
      } catch {
        // Non-fatal: Reels orgánicos suelen restringir `source` con tokens ads_read.
      }
    }

    const storyId = creative?.effective_object_story_id?.trim();
    if (!videoUrl && storyId && workingToken) {
      try {
        const storyRes = await graphFetchObject<{
          media_type?: string;
          media_url?: string;
          thumbnail_url?: string;
          permalink?: string;
        }>(
          `https://graph.facebook.com/${version}/${encodeURIComponent(storyId)}?fields=${encodeURIComponent("media_type,media_url,thumbnail_url,permalink")}`,
          { token: workingToken },
        );
        const mt = (storyRes.media_type ?? "").toUpperCase();
        if (storyRes.media_url && (mt === "VIDEO" || mt.includes("REEL"))) {
          videoUrl = storyRes.media_url;
        }
        if (!imageUrl && storyRes.thumbnail_url) imageUrl = storyRes.thumbnail_url;
        if (!permalinkUrl && storyRes.permalink) permalinkUrl = storyRes.permalink;
      } catch {
        // Story ID puede no ser accesible con ads_read; seguir con preview iframe.
      }
    }

    const isVideoAd =
      Boolean(videoId) ||
      formatRaw.toLowerCase() === "video" ||
      Boolean(videoUrl);
    if (isVideoAd && !videoUrl && adId && workingToken) {
      for (const adFormat of ["INSTAGRAM_REELS_MOBILE", "MOBILE_FEED_STANDARD"]) {
        try {
          const previewRes = await graphFetchObject<AdPreviewResponse>(
            `https://graph.facebook.com/${version}/${adId}/previews?ad_format=${adFormat}`,
            { token: workingToken },
          );
          const safeSrc = extractSafeIframeSrc(previewRes.data?.[0]?.body);
          if (safeSrc) {
            embedIframeSrc = safeSrc;
            break;
          }
        } catch {
          // Probar siguiente formato
        }
      }
    }

    return NextResponse.json({
      imageUrl,
      videoUrl,
      embedIframeSrc,
      permalinkUrl,
    });
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json(
      { error: "No se pudo obtener la vista previa del anuncio" },
      { status: 502 },
    );
  }
}
