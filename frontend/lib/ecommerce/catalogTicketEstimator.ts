import {
  computeCatalogPriceStats,
  extractPricesFromHtmlFallback,
  extractPricesFromJsonLd,
  extractPricesFromMetaTags,
  parseMoneyToken,
  type CatalogPriceStats,
  type SampleProductPrice,
} from "./ticketStats";

export type CatalogPlatform =
  | "woocommerce"
  | "shopify"
  | "tiendanube"
  | "html_structured"
  | "unknown";

export interface CatalogTicketEstimate {
  ok: boolean;
  websiteUrl: string;
  platform: CatalogPlatform;
  stats: CatalogPriceStats | null;
  sampleProducts: SampleProductPrice[];
  sourceUrls: string[];
  scrapedAt: string;
  note?: string;
}

const REQUEST_TIMEOUT_MS = 5500;
const MAX_BODY_CHARS = 1_500_000;
const USER_AGENT =
  "Mozilla/5.0 (compatible; CompanionGestCatalogEstimator/1.0; +https://companion.local)";

function isPrivateHostname(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!h) return true;
  if (
    h === "localhost" ||
    h === "127.0.0.1" ||
    h === "0.0.0.0" ||
    h === "::1" ||
    h.endsWith(".localhost") ||
    h.endsWith(".local") ||
    h.endsWith(".internal")
  ) {
    return true;
  }

  // IPv4 RFC1918 / link-local / loopback / CGNAT / metadata ranges
  const mappedIpv4 = h.match(/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  const ipv4Target = mappedIpv4 ? mappedIpv4[1]! : h;
  const ipv4 = ipv4Target.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
  }

  // Basic IPv6 private/link-local/mapped guard
  if (h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80:") || h.startsWith("::ffff:")) {
    return true;
  }

  return false;
}

export function validatePublicStoreUrl(rawUrl: string): URL | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (isPrivateHostname(url.hostname)) return null;
    if (!url.hostname.includes(".")) return null;
    return url;
  } catch {
    return null;
  }
}

const MAX_REDIRECTS = 3;

async function safeFetchText(
  url: string,
  fetchFn: typeof fetch,
  accept: string,
): Promise<{ ok: boolean; status: number; text: string; contentType: string }> {
  try {
    let currentUrl = url;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const validated = validatePublicStoreUrl(currentUrl);
      if (!validated) {
        return { ok: false, status: 0, text: "", contentType: "" };
      }

      const res = await fetchFn(validated.toString(), {
        method: "GET",
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        headers: { "User-Agent": USER_AGENT, Accept: accept },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get("location");
        if (!location || hop >= MAX_REDIRECTS) {
          return { ok: false, status: res.status, text: "", contentType: "" };
        }
        const nextUrl = new URL(location, validated.toString()).toString();
        if (!validatePublicStoreUrl(nextUrl)) {
          return { ok: false, status: 0, text: "", contentType: "" };
        }
        currentUrl = nextUrl;
        continue;
      }

      if (!res.ok) {
        return { ok: false, status: res.status, text: "", contentType: "" };
      }
      const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
      const raw = await res.text();
      return {
        ok: true,
        status: res.status,
        text: raw.slice(0, MAX_BODY_CHARS),
        contentType,
      };
    }
    return { ok: false, status: 0, text: "", contentType: "" };
  } catch {
    return { ok: false, status: 0, text: "", contentType: "" };
  }
}

async function tryWooCommerce(
  origin: string,
  fetchFn: typeof fetch,
): Promise<CatalogTicketEstimate | null> {
  const prices: number[] = [];
  const sampleProducts: SampleProductPrice[] = [];
  const sourceUrls: string[] = [];
  let currency = "ARS";

  for (let page = 1; page <= 3; page++) {
    const endpoint = `${origin}/wp-json/wc/store/v1/products?per_page=100&page=${page}`;
    const res = await safeFetchText(endpoint, fetchFn, "application/json");
    if (!res.ok || !res.contentType.includes("json")) break;

    let items: unknown;
    try {
      items = JSON.parse(res.text);
    } catch {
      break;
    }
    if (!Array.isArray(items) || items.length === 0) break;

    sourceUrls.push(endpoint);
    for (const rawItem of items) {
      if (!rawItem || typeof rawItem !== "object") continue;
      const item = rawItem as Record<string, unknown>;
      const pricesObj =
        item.prices && typeof item.prices === "object"
          ? (item.prices as Record<string, unknown>)
          : null;
      if (!pricesObj) continue;

      if (typeof pricesObj.currency_code === "string" && pricesObj.currency_code.trim()) {
        currency = pricesObj.currency_code.trim().toUpperCase();
      }
      const minorUnit = Number(pricesObj.currency_minor_unit ?? 2);
      const rawMinor = Number(pricesObj.price ?? pricesObj.regular_price ?? 0);
      const price =
        Number.isFinite(rawMinor) && rawMinor > 0
          ? rawMinor / 10 ** (Number.isFinite(minorUnit) ? minorUnit : 2)
          : parseMoneyToken(pricesObj.price as string | undefined);

      if (price != null && price > 0) {
        prices.push(price);
        const name = typeof item.name === "string" ? item.name.trim().slice(0, 80) : "";
        if (name && sampleProducts.length < 8) sampleProducts.push({ name, price });
      }
    }

    if (items.length < 100) break;
  }

  const stats = computeCatalogPriceStats(prices, currency);
  if (!stats) return null;

  return {
    ok: true,
    websiteUrl: origin,
    platform: "woocommerce",
    stats,
    sampleProducts,
    sourceUrls,
    scrapedAt: new Date().toISOString(),
    note: `Leído desde WooCommerce Store API pública (${stats.sampleSize} productos).`,
  };
}

async function tryShopify(
  origin: string,
  fetchFn: typeof fetch,
): Promise<CatalogTicketEstimate | null> {
  const endpoint = `${origin}/products.json?limit=250`;
  const res = await safeFetchText(endpoint, fetchFn, "application/json");
  if (!res.ok || !res.contentType.includes("json")) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(res.text);
  } catch {
    return null;
  }

  const products =
    parsed && typeof parsed === "object" && Array.isArray((parsed as { products?: unknown }).products)
      ? ((parsed as { products: Array<Record<string, unknown>> }).products)
      : [];
  if (products.length === 0) return null;

  const prices: number[] = [];
  const sampleProducts: SampleProductPrice[] = [];
  for (const prod of products) {
    const variants = Array.isArray(prod.variants) ? prod.variants : [];
    const firstVar = variants.find((v) => v && typeof v === "object") as Record<string, unknown> | undefined;
    const price = parseMoneyToken(firstVar?.price as string | number | undefined);
    if (price != null && price > 0) {
      prices.push(price);
      const name = typeof prod.title === "string" ? prod.title.trim().slice(0, 80) : "";
      if (name && sampleProducts.length < 8) sampleProducts.push({ name, price });
    }
  }

  const stats = computeCatalogPriceStats(prices, "ARS");
  if (!stats) return null;

  return {
    ok: true,
    websiteUrl: origin,
    platform: "shopify",
    stats,
    sampleProducts,
    sourceUrls: [endpoint],
    scrapedAt: new Date().toISOString(),
    note: `Leído desde Shopify /products.json (${stats.sampleSize} productos). Verificar moneda de la tienda.`,
  };
}

async function tryStorefrontHtml(
  origin: string,
  fetchFn: typeof fetch,
): Promise<CatalogTicketEstimate | null> {
  const candidates = [`${origin}/productos/`, `${origin}/shop/`, `${origin}/tienda/`, `${origin}/`];
  const allPrices: number[] = [];
  const sampleProducts: SampleProductPrice[] = [];
  const sourceUrls: string[] = [];
  let currency = "ARS";
  let isTiendanube = false;

  for (const url of candidates) {
    const res = await safeFetchText(url, fetchFn, "text/html,application/xhtml+xml");
    if (!res.ok || !res.text) continue;

    if (
      /tiendanube|nuvemshop|data-store=["']product-item-price/i.test(res.text)
    ) {
      isTiendanube = true;
    }

    const ld = extractPricesFromJsonLd(res.text);
    const meta = extractPricesFromMetaTags(res.text);
    const fallback = ld.prices.length < 3 ? extractPricesFromHtmlFallback(res.text) : [];

    const pagePrices = [...ld.prices, ...meta.prices, ...fallback];
    if (pagePrices.length > 0) {
      sourceUrls.push(url);
      allPrices.push(...pagePrices);
      if (ld.currency) currency = ld.currency;
      else if (meta.currency) currency = meta.currency;
      for (const s of ld.samples) {
        if (sampleProducts.length < 8) sampleProducts.push(s);
      }
    }

    if (allPrices.length >= 25) break;
  }

  const stats = computeCatalogPriceStats(allPrices, currency);
  if (!stats) return null;

  return {
    ok: true,
    websiteUrl: origin,
    platform: isTiendanube ? "tiendanube" : "html_structured",
    stats,
    sampleProducts,
    sourceUrls,
    scrapedAt: new Date().toISOString(),
    note: `Muestra pública extraída de ${sourceUrls.length} página(s) (${stats.sampleSize} precios detectados).`,
  };
}

/**
 * Estima el ticket promedio de un e-commerce leyendo únicamente sus precios públicos.
 * Orden: WooCommerce Store API → Shopify JSON → HTML público (Tiendanube / JSON-LD / meta tags).
 */
export async function estimateCatalogTicket(
  rawWebsiteUrl: string,
  options: { fetchImpl?: typeof fetch } = {},
): Promise<CatalogTicketEstimate> {
  const fetchFn = options.fetchImpl ?? fetch;
  const parsed = validatePublicStoreUrl(rawWebsiteUrl);
  const now = new Date().toISOString();

  if (!parsed) {
    return {
      ok: false,
      websiteUrl: rawWebsiteUrl,
      platform: "unknown",
      stats: null,
      sampleProducts: [],
      sourceUrls: [],
      scrapedAt: now,
      note: "URL inválida o no pública.",
    };
  }

  const origin = parsed.origin;

  const woo = await tryWooCommerce(origin, fetchFn);
  if (woo) return woo;

  const shopify = await tryShopify(origin, fetchFn);
  if (shopify) return shopify;

  const html = await tryStorefrontHtml(origin, fetchFn);
  if (html) return html;

  return {
    ok: false,
    websiteUrl: origin,
    platform: "unknown",
    stats: null,
    sampleProducts: [],
    sourceUrls: [],
    scrapedAt: now,
    note: "No se pudieron extraer precios públicos (puede requerir JS, catálogo privado o bloqueo anti-bot).",
  };
}
