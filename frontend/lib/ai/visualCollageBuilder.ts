import type { AiCompetitorSnapshot } from "./aiPromptTypes";

export type VisualCollageMode = "covers" | "carousels";

export interface CollagePostItem {
  imageUrl: string;
  mediaUrls?: string[];
  mediaType?: string;
  caption?: string;
  likesCount?: number;
  commentsCount?: number;
  viewsCount?: number;
  sharesCount?: number;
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
  mode?: VisualCollageMode;
}

export interface VisualCollageResult {
  blob: Blob;
  loadedCount: number;
  skippedCount: number;
  rowsCount: number;
}

export interface VisualCollagePage {
  id: string;
  label: string;
  filename: string;
  isClient: boolean;
  blob: Blob;
  loadedCount: number;
  skippedCount: number;
  postsCount: number;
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

function wrapCaptionLines(
  ctx: CanvasRenderingContext2D,
  rawText: string | undefined,
  maxWidth: number,
  maxLines = 2,
): string[] {
  const clean = (rawText ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";

  for (let i = 0; i < words.length; i += 1) {
    const word = words[i]!;
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) {
      lines.push(current);
      if (lines.length === maxLines) {
        const last = lines[maxLines - 1]!;
        lines[maxLines - 1] = last.length > 3 ? `${last.slice(0, -1).trimEnd()}…` : `${last}…`;
        return lines;
      }
      current = word;
    } else {
      // Palabra muy larga
      let cut = word;
      while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
        cut = cut.slice(0, -1);
      }
      lines.push(`${cut}…`);
      if (lines.length === maxLines) return lines;
      current = "";
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function isVideoUrl(url: string): boolean {
  return /\.(mp4|mov|webm)(\?|$)/i.test(url);
}

function isReelType(mediaType?: string): boolean {
  const upper = (mediaType ?? "").trim().toUpperCase();
  return upper === "VIDEO" || upper === "REEL" || upper === "REELS";
}

function getSlideImageUrls(post: CollagePostItem): string[] {
  const fromArray = (post.mediaUrls ?? [])
    .map((u) => u.trim())
    .filter((u) => Boolean(u) && !isVideoUrl(u));
  if (fromArray.length > 0) return fromArray;
  const fallback = post.imageUrl.trim();
  return fallback && !isVideoUrl(fallback) ? [fallback] : [];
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
        mediaUrls: p.mediaUrls,
        mediaType: p.mediaType,
        caption: p.caption,
        likesCount: p.likesCount,
        commentsCount: p.commentsCount,
        viewsCount: p.viewsCount,
      }))
      .filter((p) => Boolean(p.imageUrl) && !isVideoUrl(p.imageUrl))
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

function buildMetricSummary(post: CollagePostItem, slideCount?: number): string {
  const baseLabel = formatMediaTypeLabel(post.mediaType);
  const typeLabel =
    slideCount && slideCount > 1 && baseLabel === "CARRUSEL"
      ? `${baseLabel} (${slideCount})`
      : baseLabel;
  const tokens: string[] = [typeLabel];
  const likes = formatCompactCount(post.likesCount);
  const comments = formatCompactCount(post.commentsCount);
  const views = formatCompactCount(post.viewsCount);
  const shares = formatCompactCount(post.sharesCount);
  if (likes) tokens.push(`♥ ${likes}`);
  if (comments) tokens.push(`💬 ${comments}`);
  if (views) tokens.push(`👁 ${views}`);
  if (shares) tokens.push(`↗ ${shares}`);
  return tokens.join(" · ");
}

function slugifyPart(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "cuenta"
  );
}

async function renderAccountCarouselsPage(
  clientName: string,
  row: CollageAccountRow,
  pageIndex: number,
  totalPages: number,
): Promise<VisualCollagePage | null> {
  const maxSlidesPerPost = 10;
  type ExpandedGroup = {
    rowLabel: string;
    post: CollagePostItem;
    images: HTMLImageElement[];
    totalSlides: number;
  };

  const groups: ExpandedGroup[] = [];
  let loadedCount = 0;
  let skippedCount = 0;

  // En modo carruseles omitimos reels/videos para enfocarnos en piezas estáticas y slides
  const staticPosts = row.posts.filter((p) => !isReelType(p.mediaType));
  for (let pIdx = 0; pIdx < staticPosts.length; pIdx += 1) {
    const post = staticPosts[pIdx]!;
    const slideUrls = getSlideImageUrls(post).slice(0, maxSlidesPerPost);
    if (slideUrls.length === 0) continue;

    const loaded = await Promise.all(
      slideUrls.map((url) => loadImageElement(proxiedMediaUrl(url)).catch(() => null)),
    );
    const validImgs = loaded.filter((im): im is HTMLImageElement => Boolean(im));
    skippedCount += loaded.length - validImgs.length;
    if (validImgs.length > 0) {
      loadedCount += validImgs.length;
      groups.push({
        rowLabel: `${formatMediaTypeLabel(post.mediaType)} ${pIdx + 1}/${staticPosts.length}`,
        post,
        images: validImgs,
        totalSlides: validImgs.length,
      });
    }
  }

  if (loadedCount === 0 || groups.length === 0) {
    return null;
  }

  const maxCols = 5;
  const cols = Math.min(maxCols, Math.max(...groups.map((g) => g.images.length), 1));
  // 2× más resolución (480×600 por slide = 4× más píxeles) para mantener nitidez total al hacer zoom
  const s = 2;
  const pad = 28 * s;
  const tileW = 240 * s;
  const tileH = 300 * s;
  const gap = 12 * s;
  const headerH = 68 * s;
  const groupLabelH = 44 * s;
  const groupGap = 22 * s;

  const totalHeightForGroup = (imgCount: number) => {
    const linesOfTiles = Math.ceil(imgCount / maxCols);
    return groupLabelH + linesOfTiles * tileH + (linesOfTiles - 1) * gap;
  };

  const width = pad * 2 + cols * tileW + (cols - 1) * gap;
  const height =
    pad * 2 +
    headerH +
    groups.reduce((sum, g) => sum + totalHeightForGroup(g.images.length), 0) +
    Math.max(0, groups.length - 1) * groupGap;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo inicializar el canvas.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  ctx.fillStyle = "#f8f9fb";
  ctx.fillRect(0, 0, width, height);

  const dateStr = new Date().toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  ctx.fillStyle = row.isClient ? "#047857" : "#6d28d9";
  ctx.font = `800 ${22 * s}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(row.label, pad, pad + 24 * s);

  ctx.fillStyle = "#6b7280";
  ctx.font = `500 ${12.5 * s}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(
    `Página ${pageIndex + 1}/${totalPages} · ${clientName} · ${groups.length} publicaciones · ${loadedCount} slides · ${dateStr}`,
    pad,
    pad + 46 * s,
  );

  let curY = pad + headerH;
  for (const g of groups) {
    ctx.fillStyle = "#111827";
    ctx.font = `800 ${13 * s}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(
      `${g.rowLabel}  ·  ${buildMetricSummary(g.post, g.totalSlides)}`,
      pad,
      curY + 16 * s,
      width - pad * 2,
    );

    const captionPreview = wrapCaptionLines(ctx, g.post.caption, width - pad * 2, 1)[0] ?? "";
    if (captionPreview) {
      ctx.fillStyle = "#4b5563";
      ctx.font = `500 ${11.5 * s}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(captionPreview, pad, curY + 34 * s, width - pad * 2);
    }

    const startY = curY + groupLabelH;
    g.images.forEach((img, idx) => {
      const r = Math.floor(idx / maxCols);
      const c = idx % maxCols;
      const x = pad + c * (tileW + gap);
      const y = startY + r * (tileH + gap);

      ctx.save();
      drawRoundedRect(ctx, x, y, tileW, tileH, 12 * s);
      ctx.clip();
      drawCoverImage(ctx, img, x, y, tileW, tileH);
      ctx.restore();

      ctx.strokeStyle = row.isClient ? "rgba(4,120,87,0.35)" : "rgba(17,24,39,0.12)";
      ctx.lineWidth = 1.5 * s;
      drawRoundedRect(ctx, x, y, tileW, tileH, 12 * s);
      ctx.stroke();

      ctx.fillStyle = "rgba(17,24,39,0.72)";
      drawRoundedRect(ctx, x + 8 * s, y + 8 * s, 28 * s, 20 * s, 6 * s);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 ${10.5 * s}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(`${idx + 1}`, x + 22 * s, y + 21.5 * s);
      ctx.textAlign = "left";
    });

    curY += totalHeightForGroup(g.images.length) + groupGap;
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("No se pudo generar el PNG."))),
      "image/png",
    );
  });

  const shortHandle = row.label.includes("@")
    ? row.label.slice(row.label.indexOf("@"))
    : row.label;

  return {
    id: `${pageIndex + 1}-${slugifyPart(shortHandle)}`,
    label: shortHandle,
    filename: `carruseles-${slugifyPart(clientName)}-p${pageIndex + 1}-${slugifyPart(shortHandle)}.png`,
    isClient: row.isClient,
    blob,
    loadedCount,
    skippedCount,
    postsCount: groups.length,
  };
}

/**
 * Genera 1 página PNG por cuenta en modo `carousels`, o 1 grilla comparativa en modo `covers`.
 */
export async function buildVisualCollagePages(
  input: BuildVisualCollageInput,
): Promise<VisualCollagePage[]> {
  const maxPerRow = input.maxPerRow ?? 4;
  const rows = buildRows({ ...input, maxPerRow });
  if (rows.length === 0) {
    throw new Error("No hay miniaturas disponibles del cliente ni de competidores.");
  }

  if (input.mode === "carousels") {
    const pages: VisualCollagePage[] = [];
    for (let i = 0; i < rows.length; i += 1) {
      const page = await renderAccountCarouselsPage(input.clientName, rows[i]!, i, rows.length);
      if (page) pages.push(page);
    }
    if (pages.length === 0) {
      throw new Error(
        "No se pudieron cargar imágenes de carruseles o posts estáticos (los reels se omiten en este modo).",
      );
    }
    return pages;
  }

  const single = await buildVisualCollageBlob({ ...input, mode: "covers" });
  return [
    {
      id: "covers",
      label: "Portadas",
      filename: `collage-visual-${slugifyPart(input.clientName)}.png`,
      isClient: true,
      blob: single.blob,
      loadedCount: single.loadedCount,
      skippedCount: single.skippedCount,
      postsCount: single.rowsCount,
    },
  ];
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

  if (input.mode === "carousels") {
    const pages = await buildVisualCollagePages(input);
    const first = pages[0]!;
    return {
      blob: first.blob,
      loadedCount: first.loadedCount,
      skippedCount: first.skippedCount,
      rowsCount: pages.length,
    };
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
  // Escala 2× (640×800 por portada) para máxima nitidez al hacer zoom
  const s = 2;
  const pad = 32 * s;
  const tileW = 320 * s;
  const tileH = 400 * s; // Proporción 4:5 vertical (Feed de Instagram)
  const captionH = 68 * s;
  const gap = 18 * s;
  const headerH = 70 * s;
  const rowLabelH = 34 * s;
  const rowGap = 28 * s;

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
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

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
  ctx.font = `800 ${24 * s}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(`Referencia visual · ${input.clientName}`, pad, pad + 26 * s);

  ctx.fillStyle = "#6b7280";
  ctx.font = `500 ${13 * s}px system-ui, -apple-system, sans-serif`;
  ctx.fillText(
    `Comparativa 4:5 feed cliente vs competencia · ${loadedCount} piezas · ${dateStr}`,
    pad,
    pad + 48 * s,
  );

  let curY = pad + headerH;
  for (const { row, items } of preloadedRows) {
    // Etiqueta de fila
    ctx.fillStyle = row.isClient ? "#047857" : "#6d28d9";
    ctx.font = `800 ${14 * s}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(row.label, pad, curY + 20 * s);

    const tileY = curY + rowLabelH;

    items.forEach(({ post, img }, colIdx) => {
      const x = pad + colIdx * (tileW + gap);

      // Imagen 100% limpia sin overlays encima
      ctx.save();
      drawRoundedRect(ctx, x, tileY, tileW, tileH, 16 * s);
      ctx.clip();
      drawCoverImage(ctx, img, x, tileY, tileW, tileH);
      ctx.restore();

      ctx.strokeStyle = row.isClient ? "rgba(4,120,87,0.35)" : "rgba(17,24,39,0.12)";
      ctx.lineWidth = 2 * s;
      drawRoundedRect(ctx, x, tileY, tileW, tileH, 16 * s);
      ctx.stroke();

      // Fila 1 debajo de la foto: tipo (+ total slides si es carrusel) + métricas reales
      const slideCount = getSlideImageUrls(post).length;
      ctx.fillStyle = "#1f2937";
      ctx.font = `700 ${12 * s}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(buildMetricSummary(post, slideCount), x + 2 * s, tileY + tileH + 20 * s, tileW - 4 * s);

      // Fila 2-3: descripción / caption truncada a 2 líneas para dar contexto visual + copy
      ctx.fillStyle = "#6b7280";
      ctx.font = `500 ${11 * s}px system-ui, -apple-system, sans-serif`;
      const captionLines = wrapCaptionLines(ctx, post.caption, tileW - 4 * s, 2);
      captionLines.forEach((line, lineIdx) => {
        ctx.fillText(line, x + 2 * s, tileY + tileH + 38 * s + lineIdx * 15 * s, tileW - 4 * s);
      });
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
