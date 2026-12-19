"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, ShoppingBag } from "lucide-react";
import { EdgeLightButton } from "@/components/ui/EdgeLight";
import type { Client } from "@/lib/types";

type DailyMetric = {
  day: string;
  ordersCount: number;
  grossSales: number;
  shippingTotal: number;
  currency: string;
};

type OrderRow = {
  externalOrderId: string;
  orderNumber: string;
  paymentStatus: string;
  createdAtArt: string;
  subtotal: number;
  shipping: number;
  total: number;
  currency: string;
  lineItems: { id: string; name: string; quantity: number; price: number }[];
};

type MetricsResponse = {
  connected: boolean;
  storeId: string | null;
  storeName: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
  syncError: string | null;
  cached: boolean;
  metrics: DailyMetric[];
  orders: OrderRow[];
  error?: string;
};

function formatCurrency(amount: number, currency = "ARS"): string {
  try {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString("es-AR")}`;
  }
}

function formatSyncedAt(iso: string | null): string {
  if (!iso) return "sin sincronizar";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-AR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ClientDossierWebTab({
  client,
  canConnect,
}: {
  client: Client;
  canConnect: boolean;
}) {
  const [data, setData] = useState<MetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchMetrics = useCallback(
    async (refresh: boolean) => {
      if (refresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/clients/${encodeURIComponent(client.id)}/tiendanube/metrics${refresh ? "?refresh=1" : ""}`,
          { cache: "no-store" },
        );
        const json = (await res.json()) as MetricsResponse;
        if (!res.ok) throw new Error(json.error || "No se pudo cargar Tiendanube.");
        setData(json);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error al cargar métricas de Tiendanube.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [client.id],
  );

  useEffect(() => {
    void fetchMetrics(false);
  }, [fetchMetrics]);

  const totalOrders = data?.metrics.reduce((acc, m) => acc + m.ordersCount, 0) ?? 0;
  const totalSales = data?.metrics.reduce((acc, m) => acc + m.grossSales, 0) ?? 0;
  const avgTicket = totalOrders > 0 ? totalSales / totalOrders : 0;
  const currency = data?.metrics[0]?.currency ?? data?.orders[0]?.currency ?? "ARS";

  return (
    <div className="space-y-4">
      <section className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
              <ShoppingBag className="size-3.5" aria-hidden />
              Sitio web · Tiendanube
            </h3>
            {data?.connected ? (
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                Fuente: Tiendanube · actualizado {formatSyncedAt(data.lastSyncedAt)}
              </p>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            {data?.connected ? (
              <EdgeLightButton
                type="button"
                size="sm"
                variant="surface"
                disabled={refreshing}
                onClick={() => void fetchMetrics(true)}
              >
                {refreshing ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                ) : (
                  <RefreshCw className="size-3.5" aria-hidden />
                )}
                <span>{refreshing ? "Actualizando…" : "Actualizar"}</span>
              </EdgeLightButton>
            ) : canConnect ? (
              <a
                href={`/api/tiendanube/oauth/start?clientId=${encodeURIComponent(client.id)}`}
                className="ui-action inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold"
              >
                <ShoppingBag className="size-3.5" aria-hidden />
                Conectar Tiendanube
              </a>
            ) : null}
          </div>
        </div>

        {loading && !data ? (
          <p className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <Loader2 className="size-3.5 animate-spin" />
            Leyendo caché…
          </p>
        ) : null}

        {error ? (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
            {error}
          </p>
        ) : null}

        {data?.syncError || data?.lastError ? (
          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
            {data.syncError || data.lastError}
          </p>
        ) : null}

        {data && !data.connected && !loading ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 p-6 text-center text-xs text-[var(--text-muted)]">
            Este cliente todavía no tiene una tienda Tiendanube vinculada.
            {canConnect
              ? " Tocá «Conectar Tiendanube» para iniciar la vinculación OAuth."
              : " Pedile a un administrador del workspace que la conecte."}
          </div>
        ) : null}

        {data?.connected ? (
          <>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Ventas pagadas (caché)
                </p>
                <p className="mt-1 text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
                  {formatCurrency(totalSales, currency)}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Órdenes pagadas
                </p>
                <p className="mt-1 text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
                  {totalOrders}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Ticket promedio
                </p>
                <p className="mt-1 text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
                  {formatCurrency(avgTicket, currency)}
                </p>
              </div>
            </div>

            {data.orders.length === 0 ? (
              <p className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/40 p-4 text-center text-xs text-[var(--text-muted)]">
                Sin órdenes cacheadas todavía. Tocá «Actualizar» para traer las últimas órdenes pagadas.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)]">
                <table className="w-full min-w-[36rem] text-left text-xs">
                  <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)]/60 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    <tr>
                      <th className="px-3 py-2.5 font-bold">Orden</th>
                      <th className="px-3 py-2.5 font-bold">Fecha (ART)</th>
                      <th className="px-3 py-2.5 font-bold">Productos</th>
                      <th className="px-3 py-2.5 font-bold text-right">Subtotal</th>
                      <th className="px-3 py-2.5 font-bold text-right">Envío</th>
                      <th className="px-3 py-2.5 font-bold text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {data.orders.map((order) => (
                      <tr key={order.externalOrderId} className="hover:bg-[var(--ui-hover)]">
                        <td className="px-3 py-2.5 font-mono font-bold text-[var(--text-primary)]">
                          {order.orderNumber}
                        </td>
                        <td className="px-3 py-2.5 text-[var(--text-secondary)]">
                          {order.createdAtArt}
                        </td>
                        <td className="max-w-[16rem] truncate px-3 py-2.5 text-[var(--text-secondary)]">
                          {order.lineItems.length > 0
                            ? order.lineItems.map((i) => `${i.quantity}× ${i.name}`).join(", ")
                            : "—"}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {formatCurrency(order.subtotal, order.currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-[var(--text-muted)]">
                          {formatCurrency(order.shipping, order.currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold tabular-nums text-[var(--text-primary)]">
                          {formatCurrency(order.total, order.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : null}
      </section>
    </div>
  );
}
