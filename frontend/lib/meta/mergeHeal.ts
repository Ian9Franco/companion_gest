import type { ClientAd, ClientAdSet, ClientCampaign } from "@/lib/types";
import { normalizeMetaName, prefixMatchesManual } from "@/lib/meta/mergeMatch";

function unionNotes(a?: string, b?: string): string | undefined {
  const x = a?.trim() ?? "";
  const y = b?.trim() ?? "";
  if (!x) return y || undefined;
  if (!y) return x || undefined;
  if (x === y) return x;
  if (x.includes(y)) return x;
  if (y.includes(x)) return y;
  return `${x}\n${y}`;
}

function preferNonEmpty<T>(a: T | undefined, b: T | undefined): T | undefined {
  if (a != null && a !== "") return a;
  if (b != null && b !== "") return b;
  return a ?? b;
}

type WithNotes = { notes?: string };

function mergeManualFields<T extends WithNotes>(primary: T, secondary: T): T {
  return {
    ...secondary,
    ...primary,
    notes: unionNotes(
      (primary as WithNotes).notes,
      (secondary as WithNotes).notes,
    ),
    url: preferNonEmpty(
      (primary as { url?: string }).url,
      (secondary as { url?: string }).url,
    ),
    utmParams: preferNonEmpty(
      (primary as { utmParams?: string }).utmParams,
      (secondary as { utmParams?: string }).utmParams,
    ),
    audienceId: preferNonEmpty(
      (primary as { audienceId?: string }).audienceId,
      (secondary as { audienceId?: string }).audienceId,
    ),
    audienceLabel: preferNonEmpty(
      (primary as { audienceLabel?: string }).audienceLabel,
      (secondary as { audienceLabel?: string }).audienceLabel,
    ),
    geoTargeting:
      (primary as { geoTargeting?: unknown }).geoTargeting ??
      (secondary as { geoTargeting?: unknown }).geoTargeting,
    destinationUrls:
      ((primary as { destinationUrls?: string[] }).destinationUrls?.length
        ? (primary as { destinationUrls?: string[] }).destinationUrls
        : (secondary as { destinationUrls?: string[] }).destinationUrls),
    monthlyBudget: preferNonEmpty(
      (primary as { monthlyBudget?: string }).monthlyBudget,
      (secondary as { monthlyBudget?: string }).monthlyBudget,
    ),
  } as T;
}

function healAds(ads: ClientAd[]): ClientAd[] {
  const byId = new Map<string, ClientAd[]>();
  for (const ad of ads) {
    const list = byId.get(ad.id) ?? [];
    list.push(ad);
    byId.set(ad.id, list);
  }

  let working = [...ads];

  // Collapse duplicate local ids — prefer entry with externalId / metaSynced.
  const dedupedById: ClientAd[] = [];
  for (const [, group] of byId) {
    if (group.length === 1) {
      dedupedById.push(group[0]);
      continue;
    }
    const sorted = [...group].sort((a, b) => {
      const score = (x: ClientAd) =>
        (x.externalId ? 4 : 0) + (x.metaSynced ? 2 : 0) + (x.utmParams?.trim() ? 1 : 0);
      return score(b) - score(a);
    });
    let merged = sorted[0];
    for (let i = 1; i < sorted.length; i++) {
      merged = mergeManualFields(merged, sorted[i]);
    }
    dedupedById.push(merged);
  }
  working = dedupedById;

  const syncedAds = working.filter((a) => a.externalId);

  const out: ClientAd[] = [];
  const consumedNorm = new Set<string>();

  for (const ad of working) {
    if (ad.externalId) {
      out.push(ad);
      consumedNorm.add(normalizeMetaName(ad.name));
      continue;
    }
    const norm = normalizeMetaName(ad.name);
    let sibling = syncedAds.find((s) => normalizeMetaName(s.name) === norm);
    if (!sibling) {
      const prefixHits = syncedAds.filter((s) => prefixMatchesManual(ad.name, s.name));
      if (prefixHits.length === 1) sibling = prefixHits[0];
    }
    if (sibling) {
      const idx = out.findIndex((x) => x.id === sibling!.id);
      if (idx >= 0) {
        out[idx] = mergeManualFields(out[idx], ad);
      }
      continue;
    }
    if (consumedNorm.has(norm)) continue;
    consumedNorm.add(norm);
    out.push(ad);
  }

  return out;
}

function healAdSets(adSets: ClientAdSet[]): ClientAdSet[] {
  const byId = new Map<string, ClientAdSet[]>();
  for (const as of adSets) {
    const list = byId.get(as.id) ?? [];
    list.push(as);
    byId.set(as.id, list);
  }

  const mergedSets: ClientAdSet[] = [];
  for (const [, group] of byId) {
    if (group.length === 1) {
      mergedSets.push({ ...group[0], ads: healAds(group[0].ads ?? []) });
      continue;
    }
    const sorted = [...group].sort((a, b) => (b.externalId ? 1 : 0) - (a.externalId ? 1 : 0));
    let merged = { ...sorted[0], ads: healAds(sorted[0].ads ?? []) };
    for (let i = 1; i < sorted.length; i++) {
      const other = { ...sorted[i], ads: healAds(sorted[i].ads ?? []) };
      merged = mergeManualFields(merged, other);
      merged.ads = healAds([...(merged.ads ?? []), ...(other.ads ?? [])]);
    }
    mergedSets.push(merged);
  }

  const withExternal = new Map<string, ClientAdSet>();
  for (const as of mergedSets) {
    if (as.externalId) withExternal.set(normalizeMetaName(as.name), as);
  }

  const out: ClientAdSet[] = [];
  for (const as of mergedSets) {
    if (as.externalId) {
      out.push(as);
      continue;
    }
    const sibling = withExternal.get(normalizeMetaName(as.name));
    if (sibling) {
      const idx = out.findIndex((x) => x.id === sibling.id);
      if (idx >= 0) {
        const m = mergeManualFields(out[idx], as);
        m.ads = healAds([...(out[idx].ads ?? []), ...(as.ads ?? [])]);
        out[idx] = m;
      }
      continue;
    }
    out.push(as);
  }

  return out.map((as) => ({ ...as, ads: healAds(as.ads ?? []) }));
}

/** Collapse duplicate ids / shadow copies after a buggy merge. */
export function healMetaCampaigns(campaigns: ClientCampaign[]): ClientCampaign[] {
  const byId = new Map<string, ClientCampaign[]>();
  for (const c of campaigns) {
    const list = byId.get(c.id) ?? [];
    list.push(c);
    byId.set(c.id, list);
  }

  const mergedCampaigns: ClientCampaign[] = [];
  for (const [, group] of byId) {
    if (group.length === 1) {
      mergedCampaigns.push({
        ...group[0],
        adSets: healAdSets(group[0].adSets ?? []),
      });
      continue;
    }
    const sorted = [...group].sort((a, b) => (b.externalId ? 1 : 0) - (a.externalId ? 1 : 0));
    let merged: ClientCampaign = {
      ...sorted[0],
      adSets: healAdSets(sorted[0].adSets ?? []),
    };
    for (let i = 1; i < sorted.length; i++) {
      const other = { ...sorted[i], adSets: healAdSets(sorted[i].adSets ?? []) };
      merged = mergeManualFields(merged, other);
      merged.adSets = healAdSets([...(merged.adSets ?? []), ...(other.adSets ?? [])]);
    }
    mergedCampaigns.push(merged);
  }

  const out: ClientCampaign[] = [];
  const withExt = new Map<string, ClientCampaign>();
  for (const c of mergedCampaigns) {
    if (c.externalId) withExt.set(normalizeMetaName(c.name), c);
  }

  for (const c of mergedCampaigns) {
    if (c.externalId) {
      out.push(c);
      continue;
    }
    const sibling = withExt.get(normalizeMetaName(c.name));
    if (sibling) {
      const idx = out.findIndex((x) => x.id === sibling.id);
      if (idx >= 0) {
        const m = mergeManualFields(out[idx], c);
        m.adSets = healAdSets([...(out[idx].adSets ?? []), ...(c.adSets ?? [])]);
        out[idx] = m;
      }
      continue;
    }
    out.push(c);
  }

  return out.map((c) => ({ ...c, adSets: healAdSets(c.adSets ?? []) }));
}