/**
 * Name normalization and matching for Meta structure ↔ dossier merge.
 */

export function normalizeMetaName(name: string): string {
  let s = name.trim().toLowerCase();
  s = s.replace(/\s+/g, " ");
  s = s.replace(/…+$/u, "").replace(/\.{2,}$/, "").replace(/[.,;:!?]+$/g, "").trim();
  return s;
}

export function manualNameEndsEllipsis(name: string): boolean {
  const t = name.trim();
  return /…$/.test(t) || /\.\.\.$/.test(t);
}

export function namesMatchExact(manualName: string, metaName: string): boolean {
  return normalizeMetaName(manualName) === normalizeMetaName(metaName);
}

export function prefixMatchesManual(manualName: string, metaName: string): boolean {
  const manualNorm = normalizeMetaName(manualName);
  const metaNorm = normalizeMetaName(metaName);
  if (manualNorm.length < 10) return false;
  if (!metaNorm.startsWith(manualNorm)) return false;
  if (manualNameEndsEllipsis(manualName)) return true;
  return manualNorm.length >= 15;
}

export type Matchable = {
  id: string;
  externalId?: string;
  name: string;
  metaSynced?: boolean;
};

export function findEntityMatch<T extends Matchable>(
  pool: T[],
  opts: {
    metaId: string;
    metaName: string;
    consumedLocalIds: Set<string>;
    allowPrefix?: boolean;
  },
): T | undefined {
  const { metaId, metaName, consumedLocalIds, allowPrefix = true } = opts;

  const byExternal = pool.find(
    (e) => e.externalId === metaId && !consumedLocalIds.has(e.id),
  );
  if (byExternal) return byExternal;

  const available = pool.filter((e) => !consumedLocalIds.has(e.id));

  const exact = available.filter((e) => namesMatchExact(e.name, metaName));
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) {
    const withoutExt = exact.find((e) => !e.externalId);
    return withoutExt ?? exact[0];
  }

  if (!allowPrefix) return undefined;

  const prefixHits = available.filter((e) => prefixMatchesManual(e.name, metaName));
  if (prefixHits.length === 1) return prefixHits[0];

  return undefined;
}

export function findAdMatchAcrossSets(
  adSets: { ads: Matchable[] }[],
  opts: {
    metaId: string;
    metaName: string;
    consumedLocalIds: Set<string>;
  },
): Matchable | undefined {
  const flat: Matchable[] = [];
  for (const as of adSets) {
    for (const ad of as.ads ?? []) flat.push(ad);
  }
  return findEntityMatch(flat, { ...opts, allowPrefix: true });
}