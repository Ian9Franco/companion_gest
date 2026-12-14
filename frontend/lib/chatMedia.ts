import { getSupabaseClient } from "@/lib/supabase/client";

export interface ChatMediaAttachment {
  kind: "image" | "gif";
  url: string;
}

const MARKDOWN_MEDIA_RE = /!\[(img|gif)\]\(([^)\s]+)\)/gi;
const BARE_MEDIA_URL_RE =
  /https?:\/\/(?:media\d*\.giphy\.com|i\.giphy\.com|media\.tenor\.com)\/[^\s<>"']+|https?:\/\/[^\s<>"']+\.(?:gif|png|jpe?g|webp)(?:\?[^\s<>"']*)?/gi;

/**
 * Extrae imágenes y GIFs embebidos en el contenido de un mensaje (`![img](...)`,
 * `![gif](...)` o URLs directas de Giphy/imágenes) devolviendo texto limpio + adjuntos.
 */
export function parseChatMedia(raw: string): {
  media: ChatMediaAttachment[];
  text: string;
} {
  const media: ChatMediaAttachment[] = [];
  const seen = new Set<string>();

  let cleaned = raw.replace(MARKDOWN_MEDIA_RE, (_full, kindRaw: string, url: string) => {
    const kind: "image" | "gif" =
      kindRaw.toLowerCase() === "gif" || /\.gif(\?|$)/i.test(url) ? "gif" : "image";
    if (!seen.has(url)) {
      seen.add(url);
      media.push({ kind, url });
    }
    return "";
  });

  cleaned = cleaned.replace(BARE_MEDIA_URL_RE, (url) => {
    const kind: "image" | "gif" =
      /giphy\.com|tenor\.com|\.gif(\?|$)/i.test(url) ? "gif" : "image";
    if (!seen.has(url)) {
      seen.add(url);
      media.push({ kind, url });
    }
    return "";
  });

  return {
    media,
    text: cleaned.replace(/\n{3,}/g, "\n\n").trim(),
  };
}

/** Construye el payload textual compatible con team_messages.content. */
export function buildMessageWithMedia(
  text: string,
  media: ChatMediaAttachment[]
): string {
  const parts: string[] = [];
  const trimmed = text.trim();
  if (trimmed) parts.push(trimmed);
  for (const item of media) {
    parts.push(`![${item.kind === "gif" ? "gif" : "img"}](${item.url})`);
  }
  return parts.join("\n").trim();
}

/** Genera un resumen corto y legible para citas de respuesta y notificaciones. */
export function formatMessagePreview(raw: string, maxLength = 120): string {
  const { media, text } = parseChatMedia(raw);
  const mediaLabels = media.map((m) => (m.kind === "gif" ? "GIF" : "📷 Imagen"));
  const uniqueLabels = Array.from(new Set(mediaLabels));
  const combined = [text, uniqueLabels.join(" · ")].filter(Boolean).join(" · ");
  if (!combined) return "Mensaje";
  return combined.length > maxLength ? `${combined.slice(0, maxLength - 1)}…` : combined;
}

/** Limpia URLs data:base64 largas al guardar una nota en la ficha de cliente. */
export function formatMessageForClientNote(raw: string): string {
  return raw
    .replace(/!\[img\]\(data:image\/[^)\s]+\)/gi, "[Imagen adjunta en chat]")
    .replace(/!\[gif\]\(([^)\s]+)\)/gi, "GIF: $1")
    .replace(/!\[img\]\((https?:\/\/[^)\s]+)\)/gi, "Imagen: $1")
    .trim();
}

/**
 * Detecta mensajes compuestos únicamente por 1 a 3 emojis (sin texto ni números)
 * para mostrarlos en tamaño grande y sin caja pesada, estilo Instagram/WhatsApp.
 */
export function isEmojiOnly(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 24) return false;
  // Descarta cualquier carácter alfanumérico o signos de puntuación comunes
  if (/[A-Za-z0-9À-ÿ.,;:!?@#%^&*()_+\-=[\]{};:'"\\|/<>~`]/.test(trimmed)) {
    return false;
  }
  // Verifica que haya al menos un pictograma/emoji Unicode y no más de 3 bloques
  const noSpaces = trimmed.replace(/\s+/g, "");
  if (!/\p{Extended_Pictographic}/u.test(noSpaces)) return false;
  const emojiUnits = noSpaces.match(/\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*/gu);
  if (!emojiUnits || emojiUnits.length === 0 || emojiUnits.length > 3) return false;
  const stripped = noSpaces.replace(
    /\p{Extended_Pictographic}|\uFE0F|\u200D|\p{Emoji_Modifier}/gu,
    ""
  );
  return stripped.length === 0;
}

/**
 * Redimensiona y comprime una imagen en cliente (Canvas -> WebP/JPEG)
 * para garantizar envíos rápidos y livianos.
 */
export async function compressImageFile(
  file: File,
  maxSide = 880,
  quality = 0.72
): Promise<{ blob: Blob; dataUrl: string; ext: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("No se pudo leer la imagen."));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas no disponible.");
    ctx.drawImage(img, 0, 0, width, height);

    let mime = "image/webp";
    let ext = "webp";
    let dataUrl = canvas.toDataURL(mime, quality);
    if (!dataUrl.startsWith("data:image/webp")) {
      mime = "image/jpeg";
      ext = "jpg";
      dataUrl = canvas.toDataURL(mime, quality);
    }

    // Si supera ~140 KB en base64, comprimimos más para cuidar el free tier de Supabase
    if (dataUrl.length > 140_000 && maxSide > 560) {
      return compressImageFile(file, 560, 0.62);
    }

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Error al comprimir la imagen."))),
        mime,
        quality
      );
    });

    return { blob, dataUrl, ext };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Sube la imagen comprimida al bucket `chat-media` de Supabase Storage si está disponible;
 * si el bucket aún no existe o falla Storage, hace fallback limpio a data URL WebP comprimido.
 */
export async function uploadChatImage(file: File, flavorId: string): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Solo se admiten archivos de imagen.");
  }

  // Conserva GIFs animados locales chicos sin aplanarlos en canvas
  if (file.type === "image/gif" && file.size <= 350_000) {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("No se pudo leer el GIF."));
      reader.readAsDataURL(file);
    });
    return dataUrl;
  }

  const { blob, dataUrl, ext } = await compressImageFile(file);

  const supabase = getSupabaseClient();
  if (supabase) {
    try {
      const path = `${flavorId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error } = await supabase.storage
        .from("chat-media")
        .upload(path, blob, { contentType: blob.type, upsert: false });
      if (!error) {
        const { data } = supabase.storage.from("chat-media").getPublicUrl(path);
        if (data?.publicUrl) return data.publicUrl;
      }
    } catch {
      // Fallback silencioso a data URL comprimido
    }
  }

  return dataUrl;
}
