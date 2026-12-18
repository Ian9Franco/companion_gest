import { ENV_CONFIG } from "@/lib/supabase/config";
import { getSupabaseClient } from "@/lib/supabase/client";

export interface ChatMediaAttachment {
  kind: "image" | "gif";
  url: string;
  previewUrl?: string;
}

const STORAGE_REFERENCE = "chat-media:";
const PRIVATE_BUCKET = "chat-media-private";
const LEGACY_STORAGE_PREFIX = `${ENV_CONFIG.supabaseUrl}/storage/v1/object/public/chat-media/`;

export function isChatStorageReference(url: string): boolean {
  return url.startsWith(STORAGE_REFERENCE) || url.startsWith(LEGACY_STORAGE_PREFIX);
}

export async function resolveChatMediaUrl(url: string): Promise<string | null> {
  if (!isChatStorageReference(url)) return url;
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  const legacy = url.startsWith(LEGACY_STORAGE_PREFIX);
  const path = url.slice((legacy ? LEGACY_STORAGE_PREFIX : STORAGE_REFERENCE).length);
  const bucket = legacy ? "chat-media" : PRIVATE_BUCKET;
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 15 * 60);
  return data?.signedUrl ?? null;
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
    .replace(/!\[(?:img|gif)\]\((?:data:image\/|chat-media:)[^)\s]+\)/gi, "[Imagen adjunta en chat]")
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

const LONGEST_SIDE = 1600;
const START_QUALITY = 0.8;
const TARGET_BYTES = 400 * 1024;
const LEAVE_ALONE_BYTES = 200 * 1024;
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const MAX_GIF_UPLOAD_BYTES = 2 * 1024 * 1024;

type Drawable = {
  width: number;
  height: number;
  draw: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
  close: () => void;
};

/** Loads a photo with EXIF orientation applied, so phone pictures are not sideways. */
async function loadOriented(file: File): Promise<Drawable> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    return {
      width: bitmap.width,
      height: bitmap.height,
      draw: (ctx, width, height) => ctx.drawImage(bitmap, 0, 0, width, height),
      close: () => bitmap.close(),
    };
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("No se pudo leer la imagen."));
      el.src = objectUrl;
    });
    return {
      width: img.naturalWidth,
      height: img.naturalHeight,
      draw: (ctx, width, height) => ctx.drawImage(img, 0, 0, width, height),
      close: () => undefined,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), type, quality);
  });
}

function extensionFor(type: string) {
  if (type === "image/png") return "png";
  if (type === "image/webp") return "webp";
  if (type === "image/gif") return "gif";
  return "jpg";
}

/**
 * Resize and compress a photo before it is stored.
 * GIFs are returned unchanged so the animation survives. Files already under
 * ~200 KB are left alone. Everything else is capped at 1600px and WebP ~0.8.
 */
export async function compressImageFile(
  file: File
): Promise<{ blob: Blob; ext: string; contentType: string }> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("La imagen supera 15 MB.");
  }
  if (file.type === "image/gif") {
    if (file.size > MAX_GIF_UPLOAD_BYTES) {
      throw new Error("El GIF supera 2 MB. Elegí uno más chico.");
    }
    return { blob: file, ext: "gif", contentType: "image/gif" };
  }
  if (file.size <= LEAVE_ALONE_BYTES) {
    const contentType = file.type || "image/jpeg";
    return { blob: file, ext: extensionFor(contentType), contentType };
  }

  const image = await loadOriented(file);
  try {
    let maxSide = Math.min(LONGEST_SIDE, Math.max(image.width, image.height));
    let quality = START_QUALITY;
    let contentType = "image/webp";

    const render = async (side: number, nextQuality: number, type: string) => {
      const scale = Math.min(1, side / Math.max(image.width, image.height, 1));
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas no disponible.");
      image.draw(ctx, width, height);
      let blob = await canvasToBlob(canvas, type, nextQuality);
      let outType = type;
      if (type === "image/webp" && (!blob || blob.type !== "image/webp")) {
        blob = await canvasToBlob(canvas, "image/jpeg", nextQuality);
        outType = "image/jpeg";
      }
      return { blob, contentType: outType };
    };

    let rendered = await render(maxSide, quality, contentType);
    if (!rendered.blob) throw new Error("No se pudo comprimir la imagen.");
    contentType = rendered.contentType;
    let blob = rendered.blob;

    for (let attempt = 0; blob.size > TARGET_BYTES && attempt < 6; attempt += 1) {
      if (quality > 0.55) quality = Math.round((quality - 0.08) * 100) / 100;
      else maxSide = Math.max(960, Math.round(maxSide * 0.8));
      rendered = await render(maxSide, quality, contentType);
      if (!rendered.blob || rendered.blob.size >= blob.size) break;
      blob = rendered.blob;
      contentType = rendered.contentType;
    }

    if (blob.size >= file.size) {
      const originalType = file.type || "image/jpeg";
      return { blob: file, ext: extensionFor(originalType), contentType: originalType };
    }
    return { blob, ext: extensionFor(contentType), contentType };
  } finally {
    image.close();
  }
}

/** Data URL of a photo with EXIF orientation applied, for the avatar cropper. */
export async function orientedImageDataUrl(file: File): Promise<string> {
  if (file.type === "image/gif") {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("No se pudo leer el GIF."));
      reader.readAsDataURL(file);
    });
  }
  const prepared = await compressImageFile(file);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("No se pudo preparar la imagen."));
    reader.readAsDataURL(prepared.blob);
  });
}

/**
 * Persists the object reference and uses a temporary URL only for the local preview.
 */
export async function uploadChatImage(
  file: File, flavorId: string, channelId: string
): Promise<ChatMediaAttachment> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Solo se admiten archivos de imagen.");
  }

  if (file.size > 15 * 1024 * 1024) {
    throw new Error("La imagen supera 15 MB.");
  }

  const prepared = await compressImageFile(file);

  const supabase = getSupabaseClient();
  const kind = prepared.contentType === "image/gif" ? "gif" : "image";
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) throw new Error("Iniciá sesión para subir adjuntos.");
    const path = `${flavorId}/${channelId}/${userId}/${crypto.randomUUID()}.${prepared.ext}`;
    const { error } = await supabase.storage.from(PRIVATE_BUCKET).upload(path, prepared.blob, {
      contentType: prepared.contentType,
      upsert: false,
    });
    if (error) throw new Error("No se pudo subir el adjunto a este canal.");
    const url = STORAGE_REFERENCE + path;
    return { kind, url, previewUrl: await resolveChatMediaUrl(url) ?? undefined };
  }

  if (prepared.contentType === "image/gif" && prepared.blob.size > 350_000) {
    throw new Error("No se pudo subir el GIF. Probá con uno más chico.");
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ kind, url: String(reader.result || "") });
    reader.onerror = () => reject(new Error("No se pudo preparar la imagen."));
    reader.readAsDataURL(prepared.blob);
  });
}
