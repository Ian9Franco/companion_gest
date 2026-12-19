import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ART_TIMEZONE = "America/Argentina/Buenos_Aires";

export type TiendanubeLineItem = {
  id: string;
  name: string;
  quantity: number;
  price: number;
};

export type TiendanubeOrderDTO = {
  externalOrderId: string;
  orderNumber: string;
  paymentStatus: string;
  orderedAtIso: string;
  /** Día calendario en hora Argentina (YYYY-MM-DD). */
  dayArt: string;
  /** Fecha legible en hora Argentina. */
  createdAtArt: string;
  subtotal: number;
  shipping: number;
  total: number;
  currency: string;
  lineItems: TiendanubeLineItem[];
};

export type TiendanubeDailyMetric = {
  day: string;
  ordersCount: number;
  grossSales: number;
  shippingTotal: number;
  currency: string;
};

function toNumber(value: unknown): number {
  const n = typeof value === "number" ? value : Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

export function formatArtDay(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 10);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: ART_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "0000";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function formatArtLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("es-AR", {
    timeZone: ART_TIMEZONE,
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

/** Normaliza una orden cruda de Tiendanube al DTO interno de Companion. */
export function normalizeTiendanubeOrder(raw: Record<string, unknown>): TiendanubeOrderDTO | null {
  const id = String(raw.id ?? "").trim();
  if (!id) return null;

  const numberRaw = raw.number ?? id;
  const orderNumber = String(numberRaw).startsWith("#") ? String(numberRaw) : `#${numberRaw}`;
  const orderedAtIso =
    typeof raw.created_at === "string" && raw.created_at.trim()
      ? raw.created_at.trim()
      : new Date().toISOString();

  const subtotal = toNumber(raw.subtotal);
  const shipping = toNumber(raw.shipping_cost_customer ?? raw.shipping_cost_owner ?? 0);
  const total = toNumber(raw.total) || subtotal + shipping;
  const currency = typeof raw.currency === "string" && raw.currency.trim() ? raw.currency.trim() : "ARS";
  const paymentStatus = String(raw.payment_status ?? "paid").trim();

  const productsRaw = Array.isArray(raw.products) ? raw.products : [];
  const lineItems: TiendanubeLineItem[] = productsRaw.map((item, idx) => {
    const row = (item ?? {}) as Record<string, unknown>;
    return {
      id: String(row.id ?? row.product_id ?? idx),
      name: String(row.name ?? "Producto").trim(),
      quantity: Math.max(1, Math.round(toNumber(row.quantity) || 1)),
      price: toNumber(row.price),
    };
  });

  return {
    externalOrderId: id,
    orderNumber,
    paymentStatus,
    orderedAtIso,
    dayArt: formatArtDay(orderedAtIso),
    createdAtArt: formatArtLabel(orderedAtIso),
    subtotal,
    shipping,
    total,
    currency,
    lineItems,
  };
}

/** Agrega órdenes pagadas por día calendario en hora Argentina. */
export function aggregatePaidOrdersByDay(orders: TiendanubeOrderDTO[]): TiendanubeDailyMetric[] {
  const map = new Map<string, TiendanubeDailyMetric>();

  for (const order of orders) {
    if (order.paymentStatus.toLowerCase() !== "paid") continue;
    const prev = map.get(order.dayArt) ?? {
      day: order.dayArt,
      ordersCount: 0,
      grossSales: 0,
      shippingTotal: 0,
      currency: order.currency,
    };
    prev.ordersCount += 1;
    prev.grossSales = Number((prev.grossSales + order.subtotal).toFixed(2));
    prev.shippingTotal = Number((prev.shippingTotal + order.shipping).toFixed(2));
    map.set(order.dayArt, prev);
  }

  return Array.from(map.values()).sort((a, b) => b.day.localeCompare(a.day));
}

export function getTiendanubeConfig() {
  const appId = process.env.TIENDANUBE_APP_ID?.trim() ?? "";
  const appSecret = process.env.TIENDANUBE_APP_SECRET?.trim() ?? "";
  const userAgent =
    process.env.TIENDANUBE_USER_AGENT?.trim() || "CompanionGest (support@companiongest.app)";
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim().replace(/\/$/, "") ?? "";
  const encKeyB64 =
    process.env.TIENDANUBE_ENCRYPTION_KEY?.trim() ||
    process.env.DRIVE_ENCRYPTION_KEY?.trim() ||
    "";
  const encKey = encKeyB64 ? Buffer.from(encKeyB64, "base64") : Buffer.alloc(0);

  return {
    appId,
    appSecret,
    userAgent,
    appUrl,
    encKey,
    configured: Boolean(appId && appSecret && appUrl && encKey.length === 32),
  };
}

export function sealTiendanubeSecret(plaintext: string, aad: string): string {
  const { encKey } = getTiendanubeConfig();
  if (encKey.length !== 32) {
    throw new Error("Falta clave de cifrado de 32 bytes (TIENDANUBE_ENCRYPTION_KEY o DRIVE_ENCRYPTION_KEY).");
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encKey, iv);
  cipher.setAAD(Buffer.from(aad));
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

export function unsealTiendanubeSecret(sealed: string, aad: string): string {
  const { encKey } = getTiendanubeConfig();
  if (encKey.length !== 32) {
    throw new Error("Falta clave de cifrado de 32 bytes (TIENDANUBE_ENCRYPTION_KEY o DRIVE_ENCRYPTION_KEY).");
  }
  const buf = Buffer.from(sealed, "base64url");
  const cipher = createDecipheriv("aes-256-gcm", encKey, buf.subarray(0, 12));
  cipher.setAAD(Buffer.from(aad));
  cipher.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([cipher.update(buf.subarray(28)), cipher.final()]).toString("utf8");
}

/**
 * Trae órdenes pagadas desde la API de Tiendanube con paginación y filtro por rango `created_at_min`.
 */
export async function fetchTiendanubePaidOrders(params: {
  storeId: string;
  accessToken: string;
  createdAtMinIso?: string;
  maxPages?: number;
  perPage?: number;
}): Promise<TiendanubeOrderDTO[]> {
  const { userAgent } = getTiendanubeConfig();
  const perPage = Math.min(200, Math.max(1, params.perPage ?? 50));
  const maxPages = Math.min(10, Math.max(1, params.maxPages ?? 3));
  const orders: TiendanubeOrderDTO[] = [];

  for (let page = 1; page <= maxPages; page++) {
    const url = new URL(
      `https://api.tiendanube.com/v1/${encodeURIComponent(params.storeId)}/orders`,
    );
    url.searchParams.set("payment_status", "paid");
    url.searchParams.set("per_page", String(perPage));
    url.searchParams.set("page", String(page));
    if (params.createdAtMinIso) {
      url.searchParams.set("created_at_min", params.createdAtMinIso);
    }

    const res = await fetch(url, {
      headers: {
        Authentication: `bearer ${params.accessToken}`,
        "User-Agent": userAgent,
      },
      cache: "no-store",
    });

    if (res.status === 404) break;
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`Tiendanube respondió ${res.status}: ${detail.slice(0, 240)}`);
    }

    const data = (await res.json()) as unknown;
    if (!Array.isArray(data) || data.length === 0) break;

    for (const row of data) {
      if (row && typeof row === "object") {
        const dto = normalizeTiendanubeOrder(row as Record<string, unknown>);
        if (dto) orders.push(dto);
      }
    }

    if (data.length < perPage) break;
  }

  return orders;
}
