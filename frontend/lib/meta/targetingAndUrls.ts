import type {
  ClientAdSetGeoLocations,
  ClientAdSetGeoTargeting,
} from "@/lib/types";

export interface MetaGeoLocationsInput {
  countries?: string[];
  regions?: Array<{ key?: string; name?: string; country?: string }>;
  cities?: Array<{ key?: string; name?: string; region?: string; country?: string; radius?: number; distance_unit?: string }>;
  zips?: Array<{ key?: string; name?: string; primary_city_id?: number; region_id?: number; country?: string }>;
  custom_locations?: Array<{
    name?: string;
    address_string?: string;
    latitude?: number;
    longitude?: number;
    radius?: number;
    distance_unit?: string;
  }>;
  location_types?: string[];
}

export interface MetaTargetingInput {
  age_min?: number;
  age_max?: number;
  genders?: number[];
  geo_locations?: MetaGeoLocationsInput;
  excluded_geo_locations?: MetaGeoLocationsInput;
}

function asRecord(v: unknown): Record<string, unknown> | null {
  if (!v) return null;
  if (typeof v === "string") {
    try {
      const parsed = JSON.parse(v);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  return typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

function uniqueStrings(values: Array<string | undefined | null>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const val = typeof raw === "string" ? raw.trim() : "";
    if (!val || seen.has(val)) continue;
    seen.add(val);
    out.push(val);
  }
  return out;
}

function normalizeGeoLocations(
  raw?: MetaGeoLocationsInput,
): ClientAdSetGeoLocations | undefined {
  if (!raw || typeof raw !== "object") return undefined;

  const countries = uniqueStrings(raw.countries ?? []);
  const regions = uniqueStrings((raw.regions ?? []).map((r) => r?.name ?? r?.key));
  const cities = uniqueStrings(
    (raw.cities ?? []).map((c) => {
      const name = c?.name?.trim();
      if (!name) return undefined;
      if (c.radius && c.distance_unit) {
        return `${name} (+${c.radius} ${c.distance_unit})`;
      }
      return name;
    }),
  );
  const zips = uniqueStrings((raw.zips ?? []).map((z) => z?.name ?? z?.key));
  const customLocations = (raw.custom_locations ?? [])
    .filter((loc) => loc && (loc.name || loc.address_string || (loc.latitude != null && loc.longitude != null)))
    .map((loc) => ({
      ...(loc.name || loc.address_string
        ? { name: (loc.name || loc.address_string || "").trim() }
        : {}),
      ...(typeof loc.latitude === "number" ? { latitude: loc.latitude } : {}),
      ...(typeof loc.longitude === "number" ? { longitude: loc.longitude } : {}),
      ...(typeof loc.radius === "number" ? { radius: loc.radius } : {}),
      ...(loc.distance_unit ? { distanceUnit: loc.distance_unit } : {}),
    }));
  const locationTypes = uniqueStrings(raw.location_types ?? []);

  if (
    !countries.length &&
    !regions.length &&
    !cities.length &&
    !zips.length &&
    !customLocations.length &&
    !locationTypes.length
  ) {
    return undefined;
  }

  return {
    ...(countries.length ? { countries } : {}),
    ...(regions.length ? { regions } : {}),
    ...(cities.length ? { cities } : {}),
    ...(zips.length ? { zips } : {}),
    ...(customLocations.length ? { customLocations } : {}),
    ...(locationTypes.length ? { locationTypes } : {}),
  };
}

export function extractGeoTargeting(
  t?: MetaTargetingInput,
): ClientAdSetGeoTargeting | undefined {
  if (!t || typeof t !== "object") return undefined;
  const included = normalizeGeoLocations(t.geo_locations);
  const excluded = normalizeGeoLocations(t.excluded_geo_locations);
  const genders = Array.isArray(t.genders)
    ? t.genders.filter((g): g is number => typeof g === "number")
    : [];

  if (t.age_min == null && t.age_max == null && !genders.length && !included && !excluded) {
    return undefined;
  }

  return {
    ...(typeof t.age_min === "number" ? { ageMin: t.age_min } : {}),
    ...(typeof t.age_max === "number" ? { ageMax: t.age_max } : {}),
    ...(genders.length ? { genders } : {}),
    ...(included ? { included } : {}),
    ...(excluded ? { excluded } : {}),
  };
}

function summarizeGeoBucket(bucket?: ClientAdSetGeoLocations, maxItems = 4): string {
  if (!bucket) return "";
  const items: string[] = [];
  if (bucket.cities?.length) items.push(...bucket.cities);
  if (bucket.regions?.length) items.push(...bucket.regions);
  if (bucket.customLocations?.length) {
    for (const loc of bucket.customLocations) {
      if (loc.name) items.push(loc.name);
      else if (loc.latitude != null && loc.longitude != null) {
        const radius = loc.radius ? ` ${loc.radius}${loc.distanceUnit ? ` ${loc.distanceUnit}` : ""}` : "";
        items.push(`(${loc.latitude.toFixed(2)}, ${loc.longitude.toFixed(2)})${radius}`);
      }
    }
  }
  if (bucket.zips?.length) items.push(...bucket.zips);
  if (items.length === 0 && bucket.countries?.length) {
    items.push(...bucket.countries);
  }
  const unique = uniqueStrings(items);
  if (!unique.length) return "";
  const shown = unique.slice(0, maxItems).join(", ");
  return unique.length > maxItems ? `${shown} (+${unique.length - maxItems})` : shown;
}

export function formatGeoTargetingSummary(t?: MetaTargetingInput): string | undefined {
  const geo = extractGeoTargeting(t);
  if (!geo) return undefined;
  const parts: string[] = [];
  if (geo.ageMin != null || geo.ageMax != null) {
    parts.push(`${geo.ageMin ?? "?"}-${geo.ageMax ?? "65+"} años`);
  }
  const incText = summarizeGeoBucket(geo.included);
  if (incText) parts.push(`Incl: ${incText}`);
  const excText = summarizeGeoBucket(geo.excluded);
  if (excText) parts.push(`Excl: ${excText}`);
  return parts.length ? parts.join(" · ") : undefined;
}

function normalizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^https?:\/\//i.test(trimmed)) return null;
  return trimmed;
}

function pushUrl(out: string[], seen: Set<string>, raw: unknown): void {
  const url = normalizeHttpUrl(raw);
  if (!url || seen.has(url)) return;
  seen.add(url);
  out.push(url);
}

/**
 * Extrae todas las URLs de destino http(s) únicas de un creative de Meta Ads
 * (`link_data`, `video_data`, `template_data`, `child_attachments` y `asset_feed_spec`).
 */
export function extractCreativeDestinationUrls(creative?: unknown): string[] {
  const c = asRecord(creative);
  if (!c) return [];

  const out: string[] = [];
  const seen = new Set<string>();

  const oss = asRecord(c.object_story_spec);
  const linkData = asRecord(oss?.link_data);
  const videoData = asRecord(oss?.video_data);
  const templateData = asRecord(oss?.template_data);

  pushUrl(out, seen, linkData?.link);
  pushUrl(out, seen, asRecord(asRecord(linkData?.call_to_action)?.value)?.link);
  pushUrl(out, seen, asRecord(asRecord(videoData?.call_to_action)?.value)?.link);
  pushUrl(out, seen, templateData?.link);
  pushUrl(out, seen, asRecord(asRecord(templateData?.call_to_action)?.value)?.link);

  if (Array.isArray(linkData?.child_attachments)) {
    for (const child of linkData.child_attachments) {
      const ch = asRecord(child);
      if (!ch) continue;
      pushUrl(out, seen, ch.link);
      pushUrl(out, seen, asRecord(asRecord(ch.call_to_action)?.value)?.link);
    }
  }

  const assetFeed = asRecord(c.asset_feed_spec);
  if (Array.isArray(assetFeed?.link_urls)) {
    for (const entry of assetFeed.link_urls) {
      const rec = asRecord(entry);
      pushUrl(out, seen, rec?.website_url);
    }
  }
  if (Array.isArray(assetFeed?.call_to_actions)) {
    for (const cta of assetFeed.call_to_actions) {
      pushUrl(out, seen, asRecord(asRecord(cta)?.value)?.link);
    }
  }

  return out;
}

export function extractCreativeUrlTags(creative?: unknown): string {
  const c = asRecord(creative);
  const raw = c?.url_tags;
  return typeof raw === "string" ? raw.trim() : "";
}
