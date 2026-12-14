/**
 * Utilidades para detectar y reproducir videos de YouTube (watch, youtu.be, shorts, embed, live).
 */

const YT_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

/**
 * Extrae el ID de 11 caracteres de cualquier URL válida de YouTube.
 * Devuelve `null` si la URL no corresponde a un video de YouTube.
 */
export function extractYouTubeId(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const url = new URL(normalized);
    const host = url.hostname.replace(/^www\./i, "").toLowerCase();

    if (host === "youtu.be") {
      const seg = url.pathname.split("/").filter(Boolean)[0] ?? "";
      return YT_ID_REGEX.test(seg) ? seg : null;
    }

    if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com" || host === "youtube-nocookie.com") {
      const v = url.searchParams.get("v");
      if (v && YT_ID_REGEX.test(v)) return v;

      const parts = url.pathname.split("/").filter(Boolean);
      if (
        parts.length >= 2 &&
        (parts[0] === "shorts" || parts[0] === "embed" || parts[0] === "live" || parts[0] === "v")
      ) {
        return YT_ID_REGEX.test(parts[1]) ? parts[1] : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

/** Miniatura HQ de YouTube lista para tarjetas de Recursos */
export function getYouTubeThumbnail(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

/** URL de embed privacy-enhanced de YouTube con autoplay opcional */
export function getYouTubeEmbedUrl(videoId: string, autoplay = true): string {
  const params = new URLSearchParams({
    autoplay: autoplay ? "1" : "0",
    rel: "0",
    modestbranding: "1",
    playsinline: "1",
  });
  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}
