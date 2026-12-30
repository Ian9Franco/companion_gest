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
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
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

  const cols = Math.max(...rows.map((r) => r.posts.length), 1);
  const pad = 28;
  const tile = 260;
  const gap = 14;
  const headerH = 64;
  const rowLabelH = 32;
  const rowGap = 24;

  const width = pad * 2 + cols * tile + (cols - 1) * gap;
  const height =
    pad * 2 +
    headerH +
    rows.length * (rowLabelH + tile) +
    Math.max(0, rows.length - 1) * rowGap;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo inicializar el canvas.");

  // Fondo neutro oscuro para que las paletas de marca resalten sin contaminación de color
  ctx.fillStyle = "#0e1015";
  ctx.fillRect(0, 0, width, height);

  // Encabezado
  const dateStr = new Date().toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  ctx.fillStyle = "#f4f4f5";
  ctx.font = "700 22px system-ui, -apple-system, sans-serif";
  ctx.fillText(`Referencia visual · ${input.clientName}`, pad, pad + 26);

  ctx.fillStyle = "#a1a1aa";
  ctx.font = "500 13px system-ui, -apple-system, sans-serif";
  ctx.fillText(`Comparativa feed vs competencia · ${dateStr}`, pad, pad + 48);

  let loadedCount = 0;
  let skippedCount = 0;

  let curY = pad + headerH;
  for (const row of rows) {
    // Etiqueta de fila
    ctx.fillStyle = row.isClient ? "#34d399" : "#a78bfa";
    ctx.font = "700 13px system-ui, -apple-system, sans-serif";
    ctx.fillText(row.label, pad, curY + 18);

    const tileY = curY + rowLabelH;
    const loadedImgs = await Promise.all(
      row.posts.map((post) =>
        loadImageElement(proxiedMediaUrl(post.imageUrl)).catch(() => null),
      ),
    );

    row.posts.forEach((post, colIdx) => {
      const x = pad + colIdx * (tile + gap);
      const img = loadedImgs[colIdx];

      ctx.save();
      drawRoundedRect(ctx, x, tileY, tile, tile, 14);
      ctx.clip();

      if (img) {
        drawCoverImage(ctx, img, x, tileY, tile, tile);
        loadedCount += 1;
      } else {
        ctx.fillStyle = "#1a1d26";
        ctx.fillRect(x, tileY, tile, tile);
        ctx.fillStyle = "#71717a";
        ctx.font = "600 12px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Imagen no disponible", x + tile / 2, tileY + tile / 2);
        ctx.textAlign = "left";
        skippedCount += 1;
      }

      // Badge inferior (tipo + likes) para relacionar estética con engagement
      const likes = formatCompactCount(post.likesCount);
      const typeLabel = (post.mediaType || "POST").toUpperCase();
      const pillText = likes ? `${typeLabel} · ♥ ${likes}` : typeLabel;
      ctx.font = "700 11px system-ui, -apple-system, sans-serif";
      const textW = ctx.measureText(pillText).width;
      const pillW = Math.min(tile - 16, textW + 16);
      const pillH = 22;
      const pillX = x + 10;
      const pillY = tileY + tile - pillH - 10;

      ctx.fillStyle = "rgba(10, 12, 16, 0.78)";
      drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 999);
      ctx.fill();

      ctx.fillStyle = "#f4f4f5";
      ctx.fillText(pillText, pillX + 8, pillY + 15);
      ctx.restore();

      ctx.strokeStyle = row.isClient ? "rgba(52,211,153,0.4)" : "rgba(255,255,255,0.12)";
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, x, tileY, tile, tile, 14);
      ctx.stroke();
    });

    curY = tileY + tile + rowGap;
  }

  if (loadedCount === 0) {
    throw new Error("Las miniaturas no pudieron cargarse (pueden haber expirado en Instagram).");
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("No se pudo generar el PNG."))),
      "image/png",
    );
  });

  return { blob, loadedCount, skippedCount, rowsCount: rows.length };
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
