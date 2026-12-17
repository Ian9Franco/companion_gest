import type { ClientAd } from "@/lib/types";
import { parseMetaCreatedTime } from "@/lib/meta/isNewMetaEntity";

export type ClientAdsCreatedSort = "newest_first" | "oldest_first";

function createdTimeMs(ad: ClientAd): number | null {
  if (!ad.createdTime?.trim()) return null;
  const parsed = parseMetaCreatedTime(ad.createdTime);
  if (!parsed) return null;
  return parsed.getTime();
}

/** Ordena copia de anuncios por `created_time` de Meta. Sin fecha van al final si es más reciente primero. */
export function sortClientAdsByCreatedTime(
  ads: ClientAd[],
  order: ClientAdsCreatedSort = "newest_first",
): ClientAd[] {
  const missing = order === "newest_first" ? Number.NEGATIVE_INFINITY : Number.POSITIVE_INFINITY;

  return [...ads].sort((a, b) => {
    const ta = createdTimeMs(a) ?? missing;
    const tb = createdTimeMs(b) ?? missing;
    if (ta === tb) return 0;
    return order === "newest_first" ? tb - ta : ta - tb;
  });
}