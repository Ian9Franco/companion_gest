"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Loader2, RefreshCw, ShoppingBag, TrendingUp } from "lucide-react";
import { EdgeLightButton, edgeLightProps } from "@/components/ui/EdgeLight";
import { SlidingGroup } from "@/components/ui/SlidingGroup";
import { SpendAreaLineChart } from "@/components/ui/SpendAreaLineChart";
import { useSmoothWheelScroll } from "@/lib/motion/useSmoothWheelScroll";
import { MOTION_EASING } from "@/lib/motion/presets";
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
  orderedAtIso: string;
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

type RangeKey = "7d" | "14d" | "30d" | "all";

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

function formatShortDay(isoDay: string): string {
  const parts = isoDay.split("-");
  if (parts.length !== 3) return isoDay;
  return `${parts[2]}/${parts[1]}`;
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
  const [range, setRange] = useState<RangeKey>("30d");
  const [chartMode, setChartMode] = useState<"area" | "line">("area");
  const [ordersOpen, setOrdersOpen] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const ordersScrollRef = useRef<HTMLDivElement>(null);
  useSmoothWheelScroll(ordersScrollRef, { disabled: !ordersOpen });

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
    let active = true;
    fetch(`/api/clients/${encodeURIComponent(client.id)}/tiendanube/metrics`, {
      cache: "no-store",
    })
      .then(async (res) => {
        const json = (await res.json()) as MetricsResponse;
        if (!res.ok) throw new Error(json.error || "No se pudo cargar Tiendanube.");
        if (active) setData(json);
      })
      .catch((e) => {
        if (active) {
          setError(e instanceof Error ? e.message : "Error al cargar métricas de Tiendanube.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [client.id]);

  const cutoffMs = useMemo(() => {
    if (range === "all") return 0;
    const anchorIso =
      data?.lastSyncedAt ||
      (data?.metrics[0]?.day ? `${data.metrics[0].day}T23:59:59-03:00` : null);
    if (!anchorIso) return 0;
    const anchorMs = new Date(anchorIso).getTime();
    if (Number.isNaN(anchorMs)) return 0;
    const days = range === "7d" ? 7 : range === "14d" ? 14 : 30;
    return anchorMs - days * 86_400_000;
  }, [range, data?.lastSyncedAt, data?.metrics]);

  const filteredMetrics = useMemo(() => {
    const rows = data?.metrics ?? [];
    if (range === "all") return rows;
    return rows.filter((m) => new Date(`${m.day}T23:59:59-03:00`).getTime() >= cutoffMs);
  }, [data?.metrics, range, cutoffMs]);

  const filteredOrders = useMemo(() => {
    const rows = data?.orders ?? [];
    if (range === "all") return rows;
    return rows.filter((o) => {
      if (!o.orderedAtIso) return true;
      return new Date(o.orderedAtIso).getTime() >= cutoffMs;
    });
  }, [data?.orders, range, cutoffMs]);

  const summary = useMemo(() => {
    const totalOrders = filteredMetrics.reduce((acc, m) => acc + m.ordersCount, 0);
    const totalSales = filteredMetrics.reduce((acc, m) => acc + m.grossSales, 0);
    const totalShipping = filteredMetrics.reduce((acc, m) => acc + m.shippingTotal, 0);
    const avgTicket = totalOrders > 0 ? totalSales / totalOrders : 0;

    const totalUnits = filteredOrders.reduce(
      (acc, o) => acc + o.lineItems.reduce((sum, item) => sum + (item.quantity || 1), 0),
      0,
    );
    const freeShippingOrders = filteredOrders.filter((o) => o.shipping <= 0).length;
    const freeShippingPct =
      filteredOrders.length > 0 ? (freeShippingOrders / filteredOrders.length) * 100 : 0;

    let bestDay: DailyMetric | null = null;
    for (const m of filteredMetrics) {
      if (!bestDay || m.grossSales > bestDay.grossSales) bestDay = m;
    }

    const currency = filteredMetrics[0]?.currency ?? filteredOrders[0]?.currency ?? "ARS";

    return {
      totalOrders,
      totalSales,
      totalShipping,
      avgTicket,
      totalUnits,
      freeShippingPct,
      bestDay,
      currency,
    };
  }, [filteredMetrics, filteredOrders]);

  const chartSeries = useMemo(
    () => filteredMetrics.slice().sort((a, b) => a.day.localeCompare(b.day)).slice(-20),
    [filteredMetrics],
  );
  const maxDaySales = useMemo(
    () => Math.max(1, ...chartSeries.map((d) => d.grossSales)),
    [chartSeries],
  );

  const topProducts = useMemo(() => {
    const counts = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const order of filteredOrders) {
      for (const item of order.lineItems) {
        const key = item.name.trim().toLowerCase();
        if (!key) continue;
        const prev = counts.get(key) ?? { name: item.name.trim(), qty: 0, revenue: 0 };
        const qty = item.quantity || 1;
        prev.qty += qty;
        prev.revenue += (item.price || 0) * qty;
        counts.set(key, prev);
      }
    }
    return Array.from(counts.values())
      .sort((a, b) => b.qty - a.qty || b.revenue - a.revenue)
      .slice(0, 5);
  }, [filteredOrders]);

  const kpis = [
    {
      label: "Ventas pagadas",
      value: formatCurrency(summary.totalSales, summary.currency),
      dot: "#22C55E",
    },
    {
      label: "Órdenes",
      value: String(summary.totalOrders),
      dot: "#3B82F6",
    },
    {
      label: "Ticket prom.",
      value: formatCurrency(summary.avgTicket, summary.currency),
    },
    {
      label: "Unidades",
      value: String(summary.totalUnits),
    },
    {
      label: "Envíos",
      value: formatCurrency(summary.totalShipping, summary.currency),
    },
    {
      label: "Envío gratis",
      value: `${summary.freeShippingPct.toFixed(0)}%`,
    },
    {
      label: "Mejor día",
      value: summary.bestDay ? formatShortDay(summary.bestDay.day) : "—",
      dot: summary.bestDay ? "#F59E0B" : undefined,
      sub: summary.bestDay
        ? formatCurrency(summary.bestDay.grossSales, summary.currency)
        : undefined,
    },
  ];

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
          <div className="flex flex-wrap items-center gap-2">
            {data?.connected ? (
              <>
                <div className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-0.5 text-[11px] font-bold">
                  {(["7d", "14d", "30d", "all"] as const).map((key) => {
                    const active = range === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setRange(key)}
                        className={`cursor-pointer rounded-lg px-2.5 py-1 transition-colors ${
                          active
                            ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {key === "all" ? "Todo" : key}
                      </button>
                    );
                  })}
                </div>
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
              </>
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
            {/* KPIs estilo Meta Ads */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
              {kpis.map((kpi, idx) => (
                <motion.div
                  key={kpi.label}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, delay: idx * 0.02, ease: MOTION_EASING.editorial }}
                  {...edgeLightProps()}
                  className="ui-edge-light ui-selectable-surface group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)]/55 px-3.5 py-3 motion-safe:transition-transform duration-200 ease-out motion-safe:hover:-translate-y-0.5"
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      {kpi.label}
                    </p>
                    {kpi.dot ? (
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor: kpi.dot,
                          boxShadow: `0 0 8px ${kpi.dot}`,
                        }}
                      />
                    ) : null}
                  </div>
                  <p className="mt-1.5 truncate text-base font-extrabold tabular-nums text-[var(--text-primary)]">
                    {kpi.value}
                  </p>
                  {kpi.sub ? (
                    <p className="mt-0.5 truncate text-[10px] font-semibold tabular-nums text-[var(--text-muted)]">
                      {kpi.sub}
                    </p>
                  ) : null}
                </motion.div>
              ))}
            </div>

            {/* Gráfico de Área / Línea de ventas diarias + Top productos */}
            {chartSeries.length > 0 ? (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)]/40 p-4 lg:col-span-2">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <p className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                      <TrendingUp className="size-3.5 text-[#22C55E]" aria-hidden />
                      Ventas diarias
                    </p>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] font-semibold tabular-nums text-[var(--text-muted)]">
                        {chartSeries.length} día{chartSeries.length === 1 ? "" : "s"} con ventas
                      </span>
                      <SlidingGroup
                        role="group"
                        aria-label="Tipo de gráfico"
                        className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-0.5 text-[10px] font-bold"
                      >
                        <button
                          type="button"
                          aria-pressed={chartMode === "area"}
                          onClick={() => setChartMode("area")}
                          className="ui-option rounded-md px-2 py-0.5 cursor-pointer"
                        >
                          Área
                        </button>
                        <button
                          type="button"
                          aria-pressed={chartMode === "line"}
                          onClick={() => setChartMode("line")}
                          className="ui-option rounded-md px-2 py-0.5 cursor-pointer"
                        >
                          Línea
                        </button>
                      </SlidingGroup>
                    </div>
                  </div>
                  <SpendAreaLineChart
                    mode={chartMode}
                    accent="#22C55E"
                    formatValue={(n) => formatCurrency(n, chartSeries[0]?.currency ?? "ARS")}
                    points={chartSeries.map((day) => ({
                      date: day.day,
                      value: day.grossSales,
                      subtitle: `${day.ordersCount} ${day.ordersCount === 1 ? "orden" : "órdenes"}`,
                    }))}
                  />
                </div>

                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)]/40 p-4">
                  <p className="mb-3 text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                    Top productos
                  </p>
                  {topProducts.length === 0 ? (
                    <p className="text-xs text-[var(--text-muted)]">Sin productos en este rango.</p>
                  ) : (
                    <ul className="space-y-2">
                      {topProducts.map((prod) => (
                        <li
                          key={prod.name}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="min-w-0 truncate font-semibold text-[var(--text-primary)]">
                            {prod.name}
                          </span>
                          <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[var(--text-secondary)]">
                            {prod.qty} u.
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            ) : null}

            {/* Tabla de órdenes (colapsable + scroll suave con encabezado fijo) */}
            {filteredOrders.length === 0 ? (
              <p className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/40 p-4 text-center text-xs text-[var(--text-muted)]">
                Sin órdenes pagadas en este período.
              </p>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/50">
                <button
                  type="button"
                  aria-expanded={ordersOpen}
                  onClick={() => setOrdersOpen((v) => !v)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 bg-[var(--bg-canvas-alt)]/60 px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--ui-hover)]"
                >
                  <span className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
                    Órdenes pagadas
                    <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-[var(--text-primary)]">
                      {filteredOrders.length}
                    </span>
                  </span>
                  <ChevronDown
                    className={`size-4 text-[var(--text-muted)] transition-transform duration-200 ${ordersOpen ? "rotate-180" : ""}`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {ordersOpen && (
                    <motion.div
                      key="orders-collapse"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.24, ease: MOTION_EASING.editorial }}
                      className="overflow-hidden border-t border-[var(--border-subtle)]"
                    >
                      <div
                        ref={ordersScrollRef}
                        className="max-h-[360px] overflow-x-auto overflow-y-auto"
                      >
                        <table className="w-full min-w-[36rem] text-left text-xs">
                          <thead className="sticky top-0 z-10 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[10px] uppercase tracking-wider text-[var(--text-muted)] backdrop-blur-md">
                            <tr>
                              <th className="px-3 py-2.5 font-bold">Orden</th>
                              <th className="px-3 py-2.5 font-bold">Fecha (ART)</th>
                              <th className="px-3 py-2.5 font-bold">Productos</th>
                              <th className="px-3 py-2.5 text-right font-bold">Subtotal</th>
                              <th className="px-3 py-2.5 text-right font-bold">Envío</th>
                              <th className="px-3 py-2.5 text-right font-bold">Total</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border-subtle)]">
                            {filteredOrders.map((order) => (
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
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </>
        ) : null}
      </section>
    </div>
  );
}
