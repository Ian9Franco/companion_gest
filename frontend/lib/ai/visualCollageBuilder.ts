import type { AiCompetitorSnapshot } from "./aiPromptTypes";

export interface CollagePostItem {
  imageUrl: string;
  mediaType?: string;
  likesCount?: number;
}

export interface CollageAccountRow {
  label: string;
  subtitle?: string;
  isClient: boolean;
  posts: CollagePostItem[];
}

export interface BuildVisualCollageInput {
  clientName: string;
  clientHandle?: string | null;
  clientPosts: CollagePostItem[];
  competitors: AiCompetitorSnapshot[];
  maxPerRow?: number;
}

export interface VisualCollageResult {
  blob: Blob;
  loadedCount: number;
  skippedCount: number;
  rowsCount: number;
}

function proxiedMediaUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("/")) return trimmed;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (
      host.endsWith(".cdninstagram.com") ||
      host.endsWith(".fbcdn.net") ||
      host.endsWith(".instagram.com")
    ) {
      return `/api/instagram-organic/media?url=${encodeURIComponent(trimmed)}`;
    }
    return trimmed;
  } catch {
    return trimmed;
  }
}

function loadImageElement(src: string, timeoutMs = 8000): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = window.setTimeout(() => {
      img.src = "";
      reject(new Error("timeout"));
    }, timeoutMs);

    img.onload = () => {
      window.clearTimeout(timer);
      if (img.naturalWidth > 0 && img.naturalHeight > 0) resolve(img);
      else reject(new Error("empty_image"));
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error("load_error"));
    };
    img.src = src;
  });
}

function formatCompactCount(n?: number): string | null {
  if (n == null || !Number.isFinite(n) || n <= 0) return null;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function formatMediaTypeLabel(raw?: string): string {
  const upper = (raw ?? "POST").trim().toUpperCase();
  if (upper === "SIDECAR" || upper === "CAROUSEL_ALBUM" || upper === "CAROUSEL") {
    return "CARRUSEL";
  }
  if (upper === "VIDEO" || upper === "REELS" || upper === "REEL") {
    return "REEL";
  }
  if (upper === "IMAGE" || upper === "PHOTO") {
    return "FOTO";
  }
  return upper;
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
) {
  const srcRatio = img.naturalWidth / img.naturalHeight;
  const dstRatio = dw / dh;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  if (srcRatio > dstRatio) {
    sw = img.naturalHeight * dstRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / dstRatio;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function buildRows(input: BuildVisualCollageInput): CollageAccountRow[] {
  const maxPerRow = input.maxPerRow ?? 4;
  const rows: CollageAccountRow[] = [];

  if (input.clientPosts.length > 0) {
    rows.push({
      label: input.clientHandle ? `CLIENTE · @${input.clientHandle}` : `CLIENTE · ${input.clientName}`,
      subtitle: input.clientName,
      isClient: true,
      posts: input.clientPosts.slice(0, maxPerRow),
    });
  }

  for (const comp of input.competitors.slice(0, 3)) {
    const items: CollagePostItem[] = (comp.posts ?? [])
      .map((p) => ({
        imageUrl: (p.thumbnailUrl || p.mediaUrl || "").trim(),
        mediaType: p.mediaType,
        likesCount: p.likesCount,
      }))
      .filter((p) => Boolean(p.imageUrl) && !/\.mp4(\?|$)/i.test(p.imageUrl))
      .slice(0, maxPerRow);

    if (items.length > 0) {
      rows.push({
        label: `COMPETIDOR · @${comp.username}`,
        subtitle: comp.displayName || undefined,
        isClient: false,
        posts: items,
      });
    }
  }

  return rows;
}

/**
 * Construye una grilla comparativa PNG en `<canvas>` con el feed reciente del cliente
 * y los competidores monitoreados, lista para pegar (`Ctrl+V`) en ChatGPT / Claude / Gemini.
 */
export async function buildVisualCollageBlob(
  input: BuildVisualCollageInput,
): Promise<VisualCollageResult> {
  const maxPerRow = input.maxPerRow ?? 4;
  const rows = buildRows({ ...input, maxPerRow });
  if (rows.length === 0) {
    throw new Error("No hay miniaturas disponibles del cliente ni de competidores.");
  }

  // Precargar imágenes primero para omitir filas/tiles expirados en vez de dibujar cajas vacías
  const preloadedRows: Array<{
    row: CollageAccountRow;
    items: Array<{ post: CollagePostItem; img: HTMLImageElement }>;
  }> = [];
  let loadedCount = 0;
  let skippedCount = 0;

  for (const row of rows) {
    const loadedImgs = await Promise.all(
      row.posts.map((post) =>
        loadImageElement(proxiedMediaUrl(post.imageUrl)).catch(() => null),
      ),
    );
    const validItems: Array<{ post: CollagePostItem; img: HTMLImageElement }> = [];
    row.posts.forEach((post, idx) => {
      const img = loadedImgs[idx];
      if (img) {
        validItems.push({ post, img });
        loadedCount += 1;
      } else {
        skippedCount += 1;
      }
    });
    if (validItems.length > 0) {
      preloadedRows.push({ row, items: validItems });
    }
  }

  if (loadedCount === 0 || preloadedRows.length === 0) {
    throw new Error(
      "Las miniaturas no pudieron cargarse (pueden haber expirado en Instagram; re-sincronizá el feed).",
    );
  }

  const cols = Math.max(...preloadedRows.map((r) => r.items.length), 1);
  const pad = 32;
  const tileW = 320;
  const tileH = 400; // Proporción 4:5 vertical (Feed de Instagram) para no recortar texto ni composición
  const captionH = 30;
  const gap = 18;
  const headerH = 70;
  const rowLabelH = 34;
  const rowGap = 28;

  const width = pad * 2 + cols * tileW + (cols - 1) * gap;
  const height =
    pad * 2 +
    headerH +
    preloadedRows.length * (rowLabelH + tileH + captionH) +
    Math.max(0, preloadedRows.length - 1) * rowGap;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo inicializar el canvas.");

  // Fondo claro neutro de estudio para máxima fidelidad de color y lectura en IA vision
  ctx.fillStyle = "#f8f9fb";
  ctx.fillRect(0, 0, width, height);

  // Encabezado
  const dateStr = new Date().toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  ctx.fillStyle = "#111827";
  ctx.font = "800 24px system-ui, -apple-system, sans-serif";
  ctx.fillText(`Referencia visual · ${input.clientName}`, pad, pad + 26);

  ctx.fillStyle = "#6b7280";
  ctx.font = "500 13px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `Comparativa 4:5 feed cliente vs competencia · ${loadedCount} piezas · ${dateStr}`,
    pad,
    pad + 48,
  );

  let curY = pad + headerH;
  for (const { row, items } of preloadedRows) {
    // Etiqueta de fila
    ctx.fillStyle = row.isClient ? "#047857" : "#6d28d9";
    ctx.font = "800 14px system-ui, -apple-system, sans-serif";
    ctx.fillText(row.label, pad, curY + 20);

    const tileY = curY + rowLabelH;

    items.forEach(({ post, img }, colIdx) => {
      const x = pad + colIdx * (tileW + gap);

      // Imagen 100% limpia sin overlays encima
      ctx.save();
      drawRoundedRect(ctx, x, tileY, tileW, tileH, 16);
      ctx.clip();
      drawCoverImage(ctx, img, x, tileY, tileW, tileH);
      ctx.restore();

      ctx.strokeStyle = row.isClient ? "rgba(4,120,87,0.35)" : "rgba(17,24,39,0.12)";
      ctx.lineWidth = 2;
      drawRoundedRect(ctx, x, tileY, tileW, tileH, 16);
      ctx.stroke();

      // Etiqueta debajo de la foto (formato + likes) para no tapar la pieza
      const likes = formatCompactCount(post.likesCount);
      const typeLabel = formatMediaTypeLabel(post.mediaType);
      const metaText = likes ? `${typeLabel} · ♥ ${likes}` : typeLabel;
      ctx.fillStyle = "#374151";
      ctx.font = "700 12px system-ui, -apple-system, sans-serif";
      ctx.fillText(metaText, x + 4, tileY + tileH + 20);
    });

    curY = tileY + tileH + captionH + rowGap;
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("No se pudo generar el PNG."))),
      "image/png",
    );
  });

  return { blob, loadedCount, skippedCount, rowsCount: preloadedRows.length };
}

export async function copyCollageToClipboard(blob: Blob): Promise<boolean> {
  try {
    if (
      typeof navigator !== "undefined" &&
      navigator.clipboard?.write &&
      typeof ClipboardItem !== "undefined"
    ) {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      return true;
    }
  } catch {
    /* fallback caller downloads */
  }
  return false;
}

export function downloadCollagePng(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}
