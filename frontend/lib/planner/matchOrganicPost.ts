/**
 * Motor puro de matching para el Doble Check Orgánico (Planificador ↔ Instagram).
 * Compara una pieza planificada contra los posts/stories obtenidos del caché de IG
 * y devuelve un score de confianza (0–100) junto al estado sugerido.
 */

export type VerificationStatus = "unverified" | "suggested" | "verified";

export type PlannedContentFormat =
  | "reel"
  | "video"
  | "carousel"
  | "carrusel"
  | "image"
  | "placa"
  | "post"
  | "story"
  | "historia"
  | string;

export type PlannedPieceCandidate = {
  id: string;
  title?: string;
  caption?: string;
  format?: PlannedContentFormat;
  plannedDate?: string; // ISO date or datetime
  matchedExternalId?: string;
  matchedPermalink?: string;
};

export type OrganicItemCandidate = {
  id: string;
  media_type?: string; // IMAGE | VIDEO | CAROUSEL_ALBUM | STORY
  permalink?: string;
  timestamp?: string;
  caption?: string;
};

export type OrganicMatchResult = {
  status: VerificationStatus;
  score: number;
  matchedItem?: OrganicItemCandidate;
  reasons: string[];
};

const AUTO_VERIFY_THRESHOLD = 80;
const SUGGEST_THRESHOLD = 40;

const WINDOW_BEFORE_MS = 12 * 60 * 60 * 1000; // -12 h
const WINDOW_AFTER_MS = 48 * 60 * 60 * 1000; // +48 h

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(input: string): Set<string> {
  const norm = normalizeText(input);
  if (!norm) return new Set();
  return new Set(norm.split(" ").filter((t) => t.length >= 3));
}

function normalizePermalink(url: string | undefined): string {
  if (!url) return "";
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "");
}

function canonicalFormat(format: PlannedContentFormat | undefined): string {
  const f = normalizeText(format ?? "");
  if (!f) return "";
  if (f.includes("story") || f.includes("historia")) return "STORY";
  if (f.includes("reel") || f.includes("video")) return "VIDEO";
  if (f.includes("carousel") || f.includes("carrusel")) return "CAROUSEL_ALBUM";
  if (
    f.includes("image") ||
    f.includes("imagen") ||
    f.includes("placa") ||
    f.includes("post") ||
    f.includes("flyer") ||
    f.includes("foto") ||
    f.includes("diseno") ||
    f.includes("infografia")
  ) {
    return "IMAGE";
  }
  return f.toUpperCase();
}

function computeTextSimilarity(a: string, b: string): number {
  const tokensA = tokenize(a);
  const tokensB = tokenize(b);
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let shared = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) shared += 1;
  }
  return shared / Math.min(tokensA.size, tokensB.size);
}

/**
 * Evalúa la mejor coincidencia entre una pieza del Planificador y una lista
 * de publicaciones/historias reales obtenidas de Instagram.
 */
export function matchPlannedPieceToOrganic(
  piece: PlannedPieceCandidate,
  organicItems: OrganicItemCandidate[],
): OrganicMatchResult {
  if (!organicItems.length) {
    return { status: "unverified", score: 0, reasons: ["no_organic_items"] };
  }

  // 1) Match exacto por ID o permalink
  const targetPermalink = normalizePermalink(piece.matchedPermalink);
  for (const item of organicItems) {
    if (piece.matchedExternalId && item.id === piece.matchedExternalId) {
      return { status: "verified", score: 100, matchedItem: item, reasons: ["exact_id"] };
    }
    if (targetPermalink && normalizePermalink(item.permalink) === targetPermalink) {
      return { status: "verified", score: 100, matchedItem: item, reasons: ["exact_permalink"] };
    }
  }

  // 2) Scoring heurístico
  const plannedFmt = canonicalFormat(piece.format);
  const plannedTime = piece.plannedDate ? new Date(piece.plannedDate).getTime() : NaN;
  const plannedText = [piece.title ?? "", piece.caption ?? ""].join(" ").trim();

  let bestScore = 0;
  let bestItem: OrganicItemCandidate | undefined;
  let bestReasons: string[] = [];

  for (const item of organicItems) {
    let score = 0;
    const reasons: string[] = [];
    const itemFmt = canonicalFormat(item.media_type);

    // Formato (hasta 30 pts)
    if (plannedFmt && itemFmt && plannedFmt === itemFmt) {
      score += 30;
      reasons.push("format_match");
    }

    // Ventana de fecha (hasta 25 pts)
    if (Number.isFinite(plannedTime) && item.timestamp) {
      const itemTime = new Date(item.timestamp).getTime();
      if (Number.isFinite(itemTime)) {
        const diff = itemTime - plannedTime;
        if (diff >= -WINDOW_BEFORE_MS && diff <= WINDOW_AFTER_MS) {
          score += 25;
          reasons.push("date_window_match");
        }
      }
    }

    // Similitud de texto (hasta 45 pts)
    if (itemFmt !== "STORY" && plannedText && item.caption) {
      const sim = computeTextSimilarity(plannedText, item.caption);
      const textPts = Math.round(sim * 45);
      if (textPts > 0) {
        score += textPts;
        reasons.push(`text_similarity:${textPts}`);
      }
    }

    // Stories nunca se auto-verifican solo por fecha/formato (no tienen caption)
    if (itemFmt === "STORY" && score >= AUTO_VERIFY_THRESHOLD) {
      score = AUTO_VERIFY_THRESHOLD - 1;
    }

    if (score > bestScore) {
      bestScore = score;
      bestItem = item;
      bestReasons = reasons;
    }
  }

  // Todo match heurístico (sin ID/permalink exacto) queda en "suggested"
  // para confirmación manual en 1 clic mientras se calibra la precisión.
  if (bestItem && bestScore >= SUGGEST_THRESHOLD) {
    return { status: "suggested", score: bestScore, matchedItem: bestItem, reasons: bestReasons };
  }
  return { status: "unverified", score: bestScore, reasons: bestReasons };
}
