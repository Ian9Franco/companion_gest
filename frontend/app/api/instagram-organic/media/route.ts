import { NextRequest, NextResponse } from "next/server";
import { DriveError, metaFlavorMemberSession } from "@/lib/meta/serverAuth";

const ALLOWED_HOST_SUFFIXES = [
  ".cdninstagram.com",
  ".fbcdn.net",
  ".instagram.com",
];

function isAllowedMediaUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    const allowed = ALLOWED_HOST_SUFFIXES.some(
      (suffix) => host.endsWith(suffix) || host === suffix.slice(1),
    );
    return allowed ? parsed : null;
  } catch {
    return null;
  }
}

const FALLBACK_CDN_HOSTS = [
  "scontent.cdninstagram.com",
  "scontent-iad3-1.cdninstagram.com",
];

function buildCandidateUrls(primary: URL): string[] {
  const candidates = [primary.toString()];
  const host = primary.hostname.toLowerCase();
  if (host.endsWith(".fna.fbcdn.net")) {
    for (const fallbackHost of FALLBACK_CDN_HOSTS) {
      const alt = new URL(primary.toString());
      alt.hostname = fallbackHost;
      candidates.push(alt.toString());
    }
  }
  return candidates;
}

/**
 * Proxy solo lectura para media orgánica de Instagram/Meta CDN (`fbcdn.net`, `cdninstagram.com`).
 * Resuelve errores `net::ERR_NAME_NOT_RESOLVED` en subdominios regionales FNA
 * (p. ej. `instagram.fcps4-1.fna.fbcdn.net`) y bloqueos de `Referer`/CORP en el navegador.
 */
export async function GET(request: NextRequest) {
  try {
    await metaFlavorMemberSession();
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const rawUrl = request.nextUrl.searchParams.get("url")?.trim() ?? "";
  const target = isAllowedMediaUrl(rawUrl);
  if (!target) {
    return NextResponse.json({ error: "URL de media inválida o no permitida." }, { status: 400 });
  }

  const upstreamHeaders = new Headers({
    Accept: "image/*,video/*;q=0.9,*/*;q=0.5",
    "User-Agent": "Mozilla/5.0 (compatible; CompanionGestMediaProxy/1.0)",
  });
  const range = request.headers.get("range");
  if (range) upstreamHeaders.set("Range", range);

  const candidates = buildCandidateUrls(target);
  let lastError = "unknown";
  let lastStatus: number | undefined;

  for (const candidateUrl of candidates) {
    try {
      const upstream = await fetch(candidateUrl, {
        method: "GET",
        headers: upstreamHeaders,
        redirect: "follow",
        cache: "no-store",
        signal: AbortSignal.timeout(6500),
      });

      if (!upstream.ok && upstream.status !== 206) {
        lastStatus = upstream.status;
        lastError = `status_${upstream.status}`;
        continue;
      }

      const contentType = upstream.headers.get("content-type") ?? "application/octet-stream";
      if (!/^(image|video)\//i.test(contentType)) {
        lastStatus = 415;
        lastError = `content_type_${contentType}`;
        continue;
      }

      const outHeaders = new Headers({
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
        "Cross-Origin-Resource-Policy": "same-origin",
      });
      const contentLength = upstream.headers.get("content-length");
      if (contentLength) outHeaders.set("Content-Length", contentLength);
      const contentRange = upstream.headers.get("content-range");
      if (contentRange) outHeaders.set("Content-Range", contentRange);
      const acceptRanges = upstream.headers.get("accept-ranges");
      if (acceptRanges) outHeaders.set("Accept-Ranges", acceptRanges);

      return new NextResponse(upstream.body, {
        status: upstream.status,
        headers: outHeaders,
      });
    } catch (e) {
      const errObj = e as { message?: string; cause?: { code?: string; message?: string } };
      lastError = errObj.cause?.code ?? errObj.cause?.message ?? errObj.message ?? "fetch_failed";
    }
  }

  console.warn("[instagram-organic/media] all candidates failed:", lastError, target.hostname);
  return NextResponse.json(
    {
      error: "No se pudo obtener la media desde Instagram.",
      host: target.hostname,
      detail: lastError,
    },
    { status: lastStatus && lastStatus >= 400 && lastStatus < 600 ? lastStatus : 502 },
  );
}
