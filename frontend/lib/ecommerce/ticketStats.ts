export interface CatalogPriceStats {
  sampleSize: number;
  usedCount: number;
  currency: string;
  minPrice: number;
  p25: number;
  medianPrice: number;
  avgPrice: number;
  p75: number;
  maxPrice: number;
}

export interface SampleProductPrice {
  name: string;
  price: number;
}

export interface AttributionFactor {
  key: string;
  label: string;
  deltaPct: number;
  reason: string;
}

export interface AttributionEfficiencyResult {
  efficiencyPct: number;
  lowPct: number;
  highPct: number;
  factors: AttributionFactor[];
  detectedSignals: string[];
}

export interface AttributionContextInput {
  dossierText?: string;
  serviceTypes?: string[];
  hasGoogleAdsLink?: boolean;
  hasMetaLink?: boolean;
}

export interface EstimatedRoasBand {
  estimated: true;
  ticketUsed: number;
  metaPurchases: number;
  metaSpend: number;
  efficiencyPct: number;
  grossEstimatedRevenue: number;
  lowRoas: number | null;
  midRoas: number | null;
  highRoas: number | null;
  lowRevenue: number;
  midRevenue: number;
  highRevenue: number;
  disclaimer: string;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function parseMoneyToken(raw: string | number | null | undefined): number | null {
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/[^\d.,]/g, "").trim();
  if (!cleaned) return null;

  let normalized = cleaned;
  const hasComma = cleaned.includes(",");
  const hasDot = cleaned.includes(".");

  if (hasComma && hasDot) {
    normalized =
      cleaned.lastIndexOf(",") > cleaned.lastIndexOf(".")
        ? cleaned.replace(/\./g, "").replace(",", ".")
        : cleaned.replace(/,/g, "");
  } else if (hasComma) {
    const parts = cleaned.split(",");
    if (parts.length === 2 && (parts[1]?.length ?? 0) <= 2) {
      normalized = `${parts[0]}.${parts[1]}`;
    } else {
      normalized = parts.join("");
    }
  } else if (hasDot) {
    const parts = cleaned.split(".");
    if (
      parts.length > 1 &&
      (parts[parts.length - 1]?.length ?? 0) === 3 &&
      parts.every((p) => p.length > 0 && p.length <= 3)
    ) {
      normalized = parts.join("");
    }
  }

  const num = Number(normalized);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo]!;
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (idx - lo);
}

/**
 * Calcula estadísticas robustas del catálogo (recorta outliers p5–p95 cuando hay >= 10 productos).
 */
export function computeCatalogPriceStats(
  rawPrices: number[],
  currency = "ARS",
): CatalogPriceStats | null {
  const valid = rawPrices
    .filter((p) => Number.isFinite(p) && p >= 50)
    .sort((a, b) => a - b);

  if (valid.length === 0) return null;

  let used = valid;
  if (valid.length >= 10) {
    const lo = percentile(valid, 0.05);
    const hi = percentile(valid, 0.95);
    const trimmed = valid.filter((p) => p >= lo && p <= hi);
    if (trimmed.length >= 5) used = trimmed;
  }

  const sum = used.reduce((acc, v) => acc + v, 0);
  return {
    sampleSize: valid.length,
    usedCount: used.length,
    currency: currency.toUpperCase() || "ARS",
    minPrice: round2(used[0]!),
    p25: round2(percentile(used, 0.25)),
    medianPrice: round2(percentile(used, 0.5)),
    avgPrice: round2(sum / used.length),
    p75: round2(percentile(used, 0.75)),
    maxPrice: round2(used[used.length - 1]!),
  };
}

function collectOffers(
  node: unknown,
  out: { prices: number[]; currency?: string; samples: SampleProductPrice[] },
  inheritedName = "",
): void {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) collectOffers(item, out, inheritedName);
    return;
  }

  const obj = node as Record<string, unknown>;
  const typeRaw = String(obj["@type"] ?? "").toLowerCase();
  const productName =
    typeof obj.name === "string" && obj.name.trim()
      ? obj.name.trim().slice(0, 80)
      : inheritedName;

  if (typeRaw.includes("offer")) {
    const currency = typeof obj.priceCurrency === "string" ? obj.priceCurrency : undefined;
    if (currency && !out.currency) out.currency = currency;
    const price = parseMoneyToken(
      (obj.price as string | number | undefined) ??
        (obj.lowPrice as string | number | undefined) ??
        (obj.highPrice as string | number | undefined),
    );
    if (price != null && price >= 50) {
      out.prices.push(price);
      if (productName && out.samples.length < 8) {
        out.samples.push({ name: productName, price });
      }
    }
  }

  if (obj.offers) collectOffers(obj.offers, out, productName);
  if (obj["@graph"]) collectOffers(obj["@graph"], out, productName);
  if (obj.itemListElement) collectOffers(obj.itemListElement, out, productName);
  if (obj.item && typeRaw.includes("listitem")) collectOffers(obj.item, out, productName);
  if (obj.hasVariant) collectOffers(obj.hasVariant, out, productName);
}

export function extractPricesFromJsonLd(html: string): {
  prices: number[];
  currency?: string;
  samples: SampleProductPrice[];
} {
  const out: { prices: number[]; currency?: string; samples: SampleProductPrice[] } = {
    prices: [],
    samples: [],
  };
  const scriptRe = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = scriptRe.exec(html)) !== null) {
    const raw = (match[1] ?? "").trim();
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as unknown;
      collectOffers(parsed, out);
    } catch {
      /* ignore malformed JSON-LD block */
    }
  }
  return out;
}

export function extractPricesFromMetaTags(html: string): { prices: number[]; currency?: string } {
  const prices: number[] = [];
  let currency: string | undefined;

  const metaPriceRe =
    /<meta[^>]+(?:property|name|itemprop)=["'](?:product:price:amount|og:price:amount|price)["'][^>]+content=["']([^"']+)["'][^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = metaPriceRe.exec(html)) !== null) {
    const val = parseMoneyToken(m[1]);
    if (val != null && val >= 50) prices.push(val);
  }

  const metaCurRe =
    /<meta[^>]+(?:property|name|itemprop)=["'](?:product:price:currency|og:price:currency|priceCurrency)["'][^>]+content=["']([^"']+)["'][^>]*>/i;
  const cm = metaCurRe.exec(html);
  if (cm?.[1]) currency = cm[1].trim().toUpperCase();

  const itemPropRe = /itemprop=["']price["'][^>]*content=["']([^"']+)["']/gi;
  while ((m = itemPropRe.exec(html)) !== null) {
    const val = parseMoneyToken(m[1]);
    if (val != null && val >= 50) prices.push(val);
  }

  return { prices, currency };
}

/**
 * Fallback cuidadoso para tiendas Tiendanube/genéricas sin JSON-LD completo.
 * Prioriza atributos `data-store="product-item-price"` y descarta cuotas/envíos.
 */
export function extractPricesFromHtmlFallback(html: string): number[] {
  const prices: number[] = [];

  const dataStoreRe = /data-store=["']product-item-price[^"']*["'][^>]*>([^<]{1,40})</gi;
  let m: RegExpExecArray | null;
  while ((m = dataStoreRe.exec(html)) !== null) {
    const val = parseMoneyToken(m[1]);
    if (val != null && val >= 500) prices.push(val);
  }
  if (prices.length >= 3) return prices;

  const priceClassRe = /class=["'][^"']*(?:price|precio|amount)[^"']*["'][^>]*>\s*\$?\s*([\d.,]{3,16})/gi;
  while ((m = priceClassRe.exec(html)) !== null) {
    const start = Math.max(0, m.index - 80);
    const ctx = html.slice(start, m.index + 80).toLowerCase();
    if (ctx.includes("cuota") || ctx.includes("envio") || ctx.includes("envío") || ctx.includes("interés") || ctx.includes("sin interés")) {
      continue;
    }
    const val = parseMoneyToken(m[1]);
    if (val != null && val >= 500 && val <= 50_000_000) prices.push(val);
    if (prices.length >= 120) break;
  }

  return prices;
}

/**
 * Estima el factor de eficacia de atribución de Meta según los canales detectados en Companion.
 * Todos los ajustes quedan explícitamente desglosados para auditoría humana/IA.
 */
export function computeAttributionEfficiency(
  input: AttributionContextInput,
): AttributionEfficiencyResult {
  const text = `${input.dossierText ?? ""} ${(input.serviceTypes ?? []).join(" ")}`.toLowerCase();
  const serviceBlob = (input.serviceTypes ?? []).join(" ").toLowerCase();

  let efficiency = 92; // Base conservadora por sobre-atribución post-view / multi-touch de Meta.
  const factors: AttributionFactor[] = [
    {
      key: "meta_baseline",
      label: "Base Meta Ads (ventana de atribución)",
      deltaPct: -8,
      reason: "Margen conservador por atribución duplicada o view-through típica de Meta Ads.",
    },
  ];
  const detectedSignals: string[] = [];

  const hasGoogle =
    Boolean(input.hasGoogleAdsLink) ||
    /google\s*ads|youtube\s*ads|pmax|performance\s*max|google\s*shopping/.test(text) ||
    serviceBlob.includes("google");
  if (hasGoogle) {
    efficiency -= 15;
    detectedSignals.push("google_ads");
    factors.push({
      key: "google_ads",
      label: "Google Ads / YouTube / Shopping activo",
      deltaPct: -15,
      reason: "Overlap de atribución entre búsqueda/marca (Google) y descubrimiento/retargeting (Meta).",
    });
  }

  const hasPhysical =
    /local\s*f[ií]sico|sucursal|showroom|punto\s*de\s*venta|retiro\s*en\s*local|tienda\s*f[ií]sica|pick\s*up/.test(text);
  if (hasPhysical) {
    efficiency -= 12;
    detectedSignals.push("physical_store");
    factors.push({
      key: "physical_store",
      label: "Local físico / showroom / retiro",
      deltaPct: -12,
      reason: "Parte de las ventas influenciadas por pauta se concretan offline y no se reflejan igual online.",
    });
  }

  const hasWhatsapp = /whatsapp|wsp|asesoramiento|dm|mensajes?\s*directos?/.test(text);
  if (hasWhatsapp) {
    efficiency -= 8;
    detectedSignals.push("whatsapp_dm");
    factors.push({
      key: "whatsapp_dm",
      label: "Cierre híbrido por WhatsApp / DM",
      deltaPct: -8,
      reason: "Conversiones asistidas fuera del checkout reducen la correspondencia directa con compras web.",
    });
  }

  const hasMarketplace = /mercado\s*libre|meli\b|marketplace|rappi|pedidos\s*ya/.test(text);
  if (hasMarketplace) {
    efficiency -= 8;
    detectedSignals.push("marketplace");
    factors.push({
      key: "marketplace",
      label: "Presencia en marketplace (ej. Mercado Libre)",
      deltaPct: -8,
      reason: "Parte de la demanda generada por Meta puede terminar comprando en marketplace.",
    });
  }

  const clamped = Math.max(35, Math.min(95, Math.round(efficiency)));
  return {
    efficiencyPct: clamped,
    lowPct: Math.max(25, clamped - 12),
    highPct: Math.min(100, clamped + 10),
    factors,
    detectedSignals,
  };
}

export function computeEstimatedRoasBand(params: {
  metaSpend: number;
  metaPurchases: number;
  ticketPrice: number;
  efficiency: AttributionEfficiencyResult;
}): EstimatedRoasBand {
  const grossEstimatedRevenue = params.metaPurchases * params.ticketPrice;
  const lowRevenue = grossEstimatedRevenue * (params.efficiency.lowPct / 100);
  const midRevenue = grossEstimatedRevenue * (params.efficiency.efficiencyPct / 100);
  const highRevenue = grossEstimatedRevenue * (params.efficiency.highPct / 100);

  const safeRoas = (rev: number) =>
    params.metaSpend > 0 && rev > 0 ? round2(rev / params.metaSpend) : null;

  return {
    estimated: true,
    ticketUsed: round2(params.ticketPrice),
    metaPurchases: params.metaPurchases,
    metaSpend: round2(params.metaSpend),
    efficiencyPct: params.efficiency.efficiencyPct,
    grossEstimatedRevenue: round2(grossEstimatedRevenue),
    lowRevenue: round2(lowRevenue),
    midRevenue: round2(midRevenue),
    highRevenue: round2(highRevenue),
    lowRoas: safeRoas(lowRevenue),
    midRoas: safeRoas(midRevenue),
    highRoas: safeRoas(highRevenue),
    disclaimer:
      "ESTIMACIÓN basada en el precio promedio/mediano público del catálogo × compras reportadas por Meta × factor de eficacia según canales conocidos. No reemplaza ventas verificadas de Tiendanube/WooCommerce.",
  };
}
