import sharp from "sharp";

export const MAX_IMAGE_INPUT_PIXELS = 40_000_000;
export const MAX_IMAGE_WIDTH = 1200;
export const WEBP_QUALITY = 72;
export const WEBP_EFFORT = 4;
export const FALLBACK_MAX_ORIGINAL_BYTES = 1 * 1024 * 1024;

export interface OptimizedImageResult {
  buffer: Buffer;
  width: number;
  height: number;
  bytesBefore: number;
  bytesAfter: number;
  contentType: "image/webp" | "image/jpeg" | "image/png";
  ext: "webp" | "jpg" | "png";
  optimized: boolean;
}

const FALLBACK_MIME_EXT = new Map<string, { contentType: "image/jpeg" | "image/png" | "image/webp"; ext: "jpg" | "png" | "webp" }>([
  ["image/jpeg", { contentType: "image/jpeg", ext: "jpg" }],
  ["image/jpg", { contentType: "image/jpeg", ext: "jpg" }],
  ["image/png", { contentType: "image/png", ext: "png" }],
  ["image/webp", { contentType: "image/webp", ext: "webp" }],
]);

export function looksLikeSvg(input: Buffer, mimeType?: string): boolean {
  const mime = (mimeType ?? "").toLowerCase();
  if (mime.includes("svg")) return true;
  const head = input.subarray(0, 512).toString("utf8").trimStart().toLowerCase();
  return head.startsWith("<svg") || (head.startsWith("<?xml") && head.includes("<svg"));
}

function isAnimatedCandidate(mimeType?: string, input?: Buffer): boolean {
  const mime = (mimeType ?? "").toLowerCase();
  if (mime.includes("gif") || mime.includes("webp")) return true;
  if (input && input.subarray(0, 6).toString("ascii").startsWith("GIF8")) return true;
  return false;
}

/**
 * Optimiza imágenes de recursos en servidor con `sharp`:
 * - Rechaza SVG.
 * - Descarta EXIF/metadatos por defecto (sin `withMetadata`).
 * - Redimensiona a máx. 1200 px de ancho (`withoutEnlargement: true`) y convierte a WebP q=72.
 * - Preserva animación en GIF/WebP animados (`animated: true`).
 * - Si sharp falla o el resultado pesa más que el original, devuelve el original solo si
 *   es JPEG/PNG/WebP y pesa < 1 MB; de lo contrario lanza un error controlado.
 */
export async function optimizeImage(
  input: Buffer,
  mimeType?: string,
): Promise<OptimizedImageResult> {
  if (!input || input.byteLength === 0) {
    throw new Error("La imagen está vacía.");
  }

  if (looksLikeSvg(input, mimeType)) {
    throw new Error("Las imágenes SVG no están permitidas. Subí PNG, JPEG, WebP, GIF, HEIC o AVIF.");
  }

  const bytesBefore = input.byteLength;
  const animated = isAnimatedCandidate(mimeType, input);

  let sharpError: unknown = null;
  try {
    const meta = await sharp(input, {
      limitInputPixels: MAX_IMAGE_INPUT_PIXELS,
      animated,
    }).metadata();

    if (meta.format === "svg") {
      throw new Error("Las imágenes SVG no están permitidas. Subí PNG, JPEG, WebP, GIF, HEIC o AVIF.");
    }

    const totalPixels = (meta.width ?? 0) * (meta.height ?? 0);
    if (totalPixels > MAX_IMAGE_INPUT_PIXELS) {
      throw new Error(
        `La imagen supera el límite de píxeles permitido (${MAX_IMAGE_INPUT_PIXELS.toLocaleString("es-AR")}).`,
      );
    }

    const hasMultipleFrames = animated && (meta.pages ?? 1) > 1;
    const { data, info } = await sharp(input, {
      limitInputPixels: MAX_IMAGE_INPUT_PIXELS,
      animated: hasMultipleFrames,
    })
      .rotate()
      .resize({ width: MAX_IMAGE_WIDTH, withoutEnlargement: true })
      .webp({ quality: WEBP_QUALITY, effort: WEBP_EFFORT })
      .toBuffer({ resolveWithObject: true });

    if (data.byteLength <= bytesBefore) {
      return {
        buffer: data,
        width: info.width,
        height: info.height,
        bytesBefore,
        bytesAfter: data.byteLength,
        contentType: "image/webp",
        ext: "webp",
        optimized: true,
      };
    }

    // Salida WebP más pesada que la original: permitir original solo si es JPEG/PNG/WebP < 1 MB
    const fallback = FALLBACK_MIME_EXT.get((mimeType ?? "").toLowerCase().split(";")[0]!.trim());
    if (fallback && bytesBefore < FALLBACK_MAX_ORIGINAL_BYTES) {
      return {
        buffer: input,
        width: meta.width ?? info.width,
        height: meta.height ?? info.height,
        bytesBefore,
        bytesAfter: bytesBefore,
        contentType: fallback.contentType,
        ext: fallback.ext,
        optimized: false,
      };
    }

    // Si es GIF/HEIC/AVIF o >= 1 MB, devolvemos el WebP generado si quedó < 5 MB o error claro
    if (meta.format !== "jpeg" && meta.format !== "png" && meta.format !== "webp") {
      return {
        buffer: data,
        width: info.width,
        height: info.height,
        bytesBefore,
        bytesAfter: data.byteLength,
        contentType: "image/webp",
        ext: "webp",
        optimized: true,
      };
    }

    throw new Error(
      `La imagen optimizada (${data.byteLength} bytes) no mejoró el tamaño original (${bytesBefore} bytes) y el original supera 1 MB.`,
    );
  } catch (err) {
    sharpError = err;
    const msg = err instanceof Error ? err.message : String(err);
    if (
      msg.includes("SVG") ||
      msg.includes("límite de píxeles") ||
      msg.includes("pixel limit") ||
      msg.includes("exceeds pixel limit")
    ) {
      throw new Error(
        msg.includes("pixel limit")
          ? `La imagen supera el límite de píxeles permitido (${MAX_IMAGE_INPUT_PIXELS.toLocaleString("es-AR")}).`
          : msg,
      );
    }
  }

  // Fallback si sharp falló al decodificar: solo JPEG/PNG/WebP < 1 MB
  const fallback = FALLBACK_MIME_EXT.get((mimeType ?? "").toLowerCase().split(";")[0]!.trim());
  if (fallback && bytesBefore < FALLBACK_MAX_ORIGINAL_BYTES) {
    return {
      buffer: input,
      width: 0,
      height: 0,
      bytesBefore,
      bytesAfter: bytesBefore,
      contentType: fallback.contentType,
      ext: fallback.ext,
      optimized: false,
    };
  }

  const detail = sharpError instanceof Error ? sharpError.message : "error desconocido";
  throw new Error(`No se pudo optimizar la imagen (${detail}).`);
}
