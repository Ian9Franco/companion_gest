import {
  aggregatePaidOrdersByDay,
  fetchTiendanubePaidOrders,
  unsealTiendanubeSecret,
  type TiendanubeDailyMetric,
  type TiendanubeLineItem,
} from "@/lib/tiendanube/client";
import type { getSupabaseAdminClient } from "@/lib/supabase/admin";
import { trackActivity } from "@/lib/activity/emitter";

type AdminDb = NonNullable<ReturnType<typeof getSupabaseAdminClient>>;

export type TiendanubeCachePayload = {
  connected: boolean;
  storeId: string | null;
  storeName: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
  metrics: TiendanubeDailyMetric[];
  orders: {
    externalOrderId: string;
    orderNumber: string;
    paymentStatus: string;
    createdAtArt: string;
    orderedAtIso: string;
    subtotal: number;
    shipping: number;
    total: number;
    currency: string;
    lineItems: TiendanubeLineItem[];
  }[];
};

export async function readTiendanubeCache(
  db: AdminDb,
  clientId: string,
): Promise<TiendanubeCachePayload> {
  const { data: link } = await db
    .from("client_store_links")
    .select("store_id, store_name, last_synced_at, last_error")
    .eq("client_id", clientId)
    .eq("source", "tiendanube")
    .maybeSingle();

  const { data: metricsRows } = await db
    .from("client_tiendanube_metrics_daily")
    .select("day, orders_count, gross_sales, shipping_total, currency")
    .eq("client_id", clientId)
    .order("day", { ascending: false })
    .limit(60);

  const { data: orderRows } = await db
    .from("client_tiendanube_orders")
    .select(
      "external_order_id, order_number, payment_status, created_at_art, ordered_at, subtotal, shipping, total, currency, line_items",
    )
    .eq("client_id", clientId)
    .order("ordered_at", { ascending: false })
    .limit(50);

  return {
    connected: Boolean(link?.store_id),
    storeId: link?.store_id ? String(link.store_id) : null,
    storeName: link?.store_name ? String(link.store_name) : null,
    lastSyncedAt: link?.last_synced_at ? String(link.last_synced_at) : null,
    lastError: link?.last_error ? String(link.last_error) : null,
    metrics: (metricsRows ?? []).map((r) => ({
      day: String(r.day),
      ordersCount: Number(r.orders_count ?? 0),
      grossSales: Number(r.gross_sales ?? 0),
      shippingTotal: Number(r.shipping_total ?? 0),
      currency: String(r.currency ?? "ARS"),
    })),
    orders: (orderRows ?? []).map((o) => ({
      externalOrderId: String(o.external_order_id),
      orderNumber: String(o.order_number),
      paymentStatus: String(o.payment_status ?? "paid"),
      createdAtArt: String(o.created_at_art ?? ""),
      orderedAtIso: String(o.ordered_at ?? ""),
      subtotal: Number(o.subtotal ?? 0),
      shipping: Number(o.shipping ?? 0),
      total: Number(o.total ?? 0),
      currency: String(o.currency ?? "ARS"),
      lineItems: Array.isArray(o.line_items) ? (o.line_items as TiendanubeLineItem[]) : [],
    })),
  };
}

export async function syncClientTiendanubeStore(
  db: AdminDb,
  clientId: string,
  triggerSource: "manual" | "cron",
): Promise<{ ok: boolean; ordersCount: number; error?: string }> {
  const startedMs = Date.now();
  const { data: link, error: linkErr } = await db
    .from("client_store_links")
    .select("id, client_id, flavor_id, store_id, store_name, encrypted_access_token")
    .eq("client_id", clientId)
    .eq("source", "tiendanube")
    .maybeSingle();

  if (linkErr || !link) {
    return { ok: false, ordersCount: 0, error: "Tienda Tiendanube no vinculada." };
  }

  const flavorId = String(link.flavor_id || "companion");
  const storeLabel = link.store_name ? String(link.store_name) : `Tienda ${link.store_id}`;

  try {
    const aad = `tiendanube:${link.client_id}:${link.flavor_id}`;
    const accessToken = unsealTiendanubeSecret(String(link.encrypted_access_token), aad);

    const since = new Date(Date.now() - 45 * 86_400_000).toISOString();
    const orders = await fetchTiendanubePaidOrders({
      storeId: String(link.store_id),
      accessToken,
      createdAtMinIso: since,
      maxPages: 3,
      perPage: 50,
    });

    const daily = aggregatePaidOrdersByDay(orders);
    const nowIso = new Date().toISOString();

    if (daily.length > 0) {
      await db.from("client_tiendanube_metrics_daily").upsert(
        daily.map((m) => ({
          client_id: link.client_id,
          flavor_id: link.flavor_id,
          day: m.day,
          orders_count: m.ordersCount,
          gross_sales: m.grossSales,
          shipping_total: m.shippingTotal,
          currency: m.currency,
          updated_at: nowIso,
        })),
        { onConflict: "client_id,day" },
      );
    }

    const latestOrders = orders
      .slice()
      .sort((a, b) => b.orderedAtIso.localeCompare(a.orderedAtIso))
      .slice(0, 50);

    if (latestOrders.length > 0) {
      await db.from("client_tiendanube_orders").upsert(
        latestOrders.map((o) => ({
          client_id: link.client_id,
          flavor_id: link.flavor_id,
          store_id: String(link.store_id),
          external_order_id: o.externalOrderId,
          order_number: o.orderNumber,
          payment_status: o.paymentStatus,
          created_at_art: o.createdAtArt,
          ordered_at: o.orderedAtIso,
          subtotal: o.subtotal,
          shipping: o.shipping,
          total: o.total,
          currency: o.currency,
          line_items: o.lineItems,
          updated_at: nowIso,
        })),
        { onConflict: "client_id,external_order_id" },
      );
    }

    await db
      .from("client_store_links")
      .update({ last_synced_at: nowIso, last_error: null, updated_at: nowIso })
      .eq("id", link.id);

    trackActivity({
      flavor_id: flavorId,
      category: "sync",
      action: "sync.tiendanube.completed",
      entity_type: "client",
      entity_id: clientId,
      entity_label: storeLabel,
      status: "ok",
      source: "server",
      metadata: {
        provider: "tiendanube",
        trigger: triggerSource,
        durationMs: Date.now() - startedMs,
        ordersSynced: latestOrders.length,
        daysSynced: daily.length,
      },
    });

    return { ok: true, ordersCount: latestOrders.length };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Error al sincronizar Tiendanube.";
    await db
      .from("client_store_links")
      .update({ last_error: message, updated_at: new Date().toISOString() })
      .eq("id", link.id);

    trackActivity({
      flavor_id: flavorId,
      category: "sync",
      action: "sync.tiendanube.failed",
      entity_type: "client",
      entity_id: clientId,
      entity_label: storeLabel,
      status: "error",
      error_message: message,
      source: "server",
      metadata: {
        provider: "tiendanube",
        trigger: triggerSource,
        durationMs: Date.now() - startedMs,
      },
    });

    return { ok: false, ordersCount: 0, error: message };
  }
}
