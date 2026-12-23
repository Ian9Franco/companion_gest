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

  try {
    const upstreamHeaders = new Headers({
      Accept: "image/*,video/*;q=0.9,*/*;q=0.5",
      "User-Agent": "Mozilla/5.0 (compatible; CompanionGestMediaProxy/1.0)",
    });
    const range = request.headers.get("range");
    if (range) upstreamHeaders.set("Range", range);

    const upstream = await fetch(target.toString(), {
      method: "GET",
      headers: upstreamHeaders,
      redirect: "follow",
      cache: "force-cache",
    });

    if (!upstream.ok && upstream.status !== 206) {
      return NextResponse.json(
        { error: `CDN respondió ${upstream.status}` },
        { status: upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502 },
      );
    }

    const contentType = upstream.headers.get("content-type") ?? "application/octet-stream";
    if (!/^(image|video)\//i.test(contentType)) {
      return NextResponse.json({ error: "Tipo de contenido no permitido." }, { status: 415 });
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
    console.warn(
      "[instagram-organic/media] proxy error:",
      e instanceof Error ? e.message : String(e),
    );
    return NextResponse.json({ error: "No se pudo obtener la media desde Instagram." }, { status: 502 });
  }
}
