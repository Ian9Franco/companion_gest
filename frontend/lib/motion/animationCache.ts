"use client";

/**
 * Caché centralizada en memoria para animaciones y mapas ópticos:
 * - `hasPlayedReveal` / `markRevealPlayed`: evita repetir animaciones de entrada
 *   costosas al volver a rutas ya visitadas (navegación instantánea).
 * - `getCachedRefractionMap`: cachea data URLs de mapas de desplazamiento SVG
 *   (LRU acotado) para no recomputar píxeles ni `canvas.toDataURL()` en cada hover.
 */

const playedReveals = new Set<string>();
const refractionMapCache = new Map<string, string>();
const MAX_REFRACTION_ENTRIES = 24;

export function hasPlayedReveal(key: string): boolean {
  return playedReveals.has(key);
}

export function markRevealPlayed(key: string): void {
  playedReveals.add(key);
}

export function getCachedRefractionMap(key: string, compute: () => string | null): string | null {
  const existing = refractionMapCache.get(key);
  if (existing) {
    // Refresca orden LRU
    refractionMapCache.delete(key);
    refractionMapCache.set(key, existing);
    return existing;
  }

  const created = compute();
  if (!created) return null;

  if (refractionMapCache.size >= MAX_REFRACTION_ENTRIES) {
    const oldestKey = refractionMapCache.keys().next().value;
    if (oldestKey !== undefined) {
      refractionMapCache.delete(oldestKey);
    }
  }
  refractionMapCache.set(key, created);
  return created;
}
