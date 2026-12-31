/**
 * Fase 4A — Huella visual perceptual (`dHash` 64 bits) sin dependencias nativas.
 *
 * El cálculo de píxeles 9×8 en escala de grises puede venir de:
 * - el cliente (Canvas API) al adjuntar un flyer de Drive (cero costo server), o
 * - `sharp` en servidor / GitHub Actions en la Etapa 4B.
 */

export const DHASH_HEX_LENGTH = 16;
export const VISUAL_MATCH_MAX_DISTANCE = 8;
export const VISUAL_AMBIGUOUS_MAX_DISTANCE = 18;
/** Margen mínimo (bits) entre el mejor candidato y el segundo para considerarlo único. */
export const VISUAL_UNIQUE_MARGIN_BITS = 5;

export type VisualMatchClassification = "match" | "ambiguous" | "different";

/**
 * Calcula un `dHash` de 64 bits (16 chars hex) a partir de una matriz 9×8 (72 valores 0..255).
 * Compara cada píxel con su vecino derecho (8 comparaciones × 8 filas = 64 bits).
 */
export function computeDHashFromGrayscale(pixels9x8: ArrayLike<number>): string {
  if (pixels9x8.length !== 72) {
    throw new Error("dHash requiere exactamente 72 píxeles (9×8 en escala de grises).");
  }
  let bits = BigInt(0);
  let bitIdx = 0;
  for (let row = 0; row < 8; row += 1) {
    const base = row * 9;
    for (let col = 0; col < 8; col += 1) {
      if ((pixels9x8[base + col] ?? 0) > (pixels9x8[base + col + 1] ?? 0)) {
        bits |= BigInt(1) << BigInt(63 - bitIdx);
      }
      bitIdx += 1;
    }
  }
  return bits.toString(16).padStart(DHASH_HEX_LENGTH, "0");
}

export function isValidDHash(hash: unknown): hash is string {
  return typeof hash === "string" && /^[0-9a-f]{16}$/i.test(hash.trim());
}

/** Distancia de Hamming (cantidad de bits diferentes, 0..64) entre dos dHash hex. */
export function hammingDistanceHex(a: string, b: string): number {
  const ha = a.trim().toLowerCase();
  const hb = b.trim().toLowerCase();
  if (!isValidDHash(ha) || !isValidDHash(hb)) {
    throw new Error("Ambos hashes deben ser strings hex de 16 caracteres.");
  }
  let xor = BigInt(`0x${ha}`) ^ BigInt(`0x${hb}`);
  let dist = 0;
  while (xor > BigInt(0)) {
    dist += Number(xor & BigInt(1));
    xor >>= BigInt(1);
  }
  return dist;
}

export function classifyVisualDistance(distance: number): VisualMatchClassification {
  if (distance <= VISUAL_MATCH_MAX_DISTANCE) return "match";
  if (distance <= VISUAL_AMBIGUOUS_MAX_DISTANCE) return "ambiguous";
  return "different";
}

export interface VisualCandidateHash {
  id: string;
  hash: string;
  mediaUrl?: string;
}

export type VisualEvaluationOutcome =
  | { kind: "match"; candidateId: string; distance: number; unique: true }
  | {
      kind: "tiebreak_needed";
      reason: "ambiguous_zone" | "close_candidates";
      bestDistance: number;
      candidates: Array<{ id: string; distance: number; mediaUrl?: string }>;
    }
  | { kind: "no_match"; bestDistance: number | null };

/**
 * Evalúa una referencia (`refHash`) contra las historias/posts candidatos del MISMO cliente.
 * - Si hay un único ganador claro (≤ 8 bits y margen ≥ 5 bits sobre el 2do) → `match`.
 * - Si cae en zona gris (9..18 bits) o hay empate (ej. 3 flyers con la misma plantilla) → `tiebreak_needed`
 *   para derivar a Gemini Vision o dejar en `suggested` (nunca auto-verifica a ciegas).
 */
export function evaluateVisualCandidates(
  refHash: string,
  candidates: VisualCandidateHash[],
  claimed: Set<string> = new Set(),
): VisualEvaluationOutcome {
  if (!isValidDHash(refHash)) {
    return { kind: "no_match", bestDistance: null };
  }

  const scored = candidates
    .filter((c) => !claimed.has(c.id) && isValidDHash(c.hash))
    .map((c) => ({
      id: c.id,
      distance: hammingDistanceHex(refHash, c.hash),
      mediaUrl: c.mediaUrl,
    }))
    .sort((a, b) => a.distance - b.distance);

  if (!scored.length) {
    return { kind: "no_match", bestDistance: null };
  }

  const best = scored[0]!;
  const second = scored[1];
  const classification = classifyVisualDistance(best.distance);

  if (classification === "different") {
    return { kind: "no_match", bestDistance: best.distance };
  }

  const hasClearMargin =
    !second || second.distance - best.distance >= VISUAL_UNIQUE_MARGIN_BITS;

  if (classification === "match" && hasClearMargin) {
    return {
      kind: "match",
      candidateId: best.id,
      distance: best.distance,
      unique: true,
    };
  }

  const contenders = scored
    .filter((c) => c.distance <= VISUAL_AMBIGUOUS_MAX_DISTANCE)
    .slice(0, 4);

  return {
    kind: "tiebreak_needed",
    reason: hasClearMargin ? "ambiguous_zone" : "close_candidates",
    bestDistance: best.distance,
    candidates: contenders,
  };
}
