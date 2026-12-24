"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Loader2, Scale } from "lucide-react";
import { ActivityRibbon } from "@/components/ui/ActivityRibbon";
import { SlidingGroup } from "@/components/ui/SlidingGroup";
import { useClientMetaOverview } from "@/lib/meta/useClientMetaOverview";
import {
  computeWebMetaRoas,
  type MetaEntitySpendInput,
  type WebDailyInput,
} from "@/lib/meta/webMetaRoas";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { Client } from "@/lib/types";

type RoasRibbonMetric = "roas" | "webSales" | "metaSpend";

function formatMoney(amount: number, currency = "ARS"): string {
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

function formatRoasPesos(roas: number): string {
  return new Intl.NumberFormat("es-AR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(roas);
}

function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
}

function roasStatus(roas: number | null): { label: string; color: string } {
  if (roas == null) return { label: "Sin pauta", color: "#9CA3AF" };
  if (roas >= 3) return { label: "Rentable", color: "#22C55E" };
  if (roas >= 1.5) return { label: "Ajustado", color: "#F59E0B" };
  return { label: "Bajo retorno", color: "#EF4444" };
}

export function ClientWebMetaRoasPanel({
  client,
  webDaily,
  currency,
  windowDays,
  rangeLabel,
}: {
  client: Client;
  webDaily: WebDailyInput[];
  currency: string;
  windowDays: 7 | 30;
  rangeLabel: string;
}) {
  const overview = useClientMetaOverview(client.id, client.dossier, windowDays);
  const [metric, setMetric] = useState<RoasRibbonMetric>("roas");
  const [excludeShipping, setExcludeShipping] = useState(true);
  const [entitySpendRows, setEntitySpendRows] = useState<MetaEntitySpendInput[]>([]);

  const dateBounds = useMemo(() => {
    if (webDaily.length === 0) return null;
    const days = webDaily.map((w) => w.day).sort();
    return { minDay: days[0], maxDay: days[days.length - 1] };
  }, [webDaily]);

  useEffect(() => {
    if (!dateBounds || !isSupabaseConfigured()) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let cancelled = false;
    void (async () => {
      const { data } = await supabase
        .from("client_ad_entity_metrics_daily")
        .select("entity_id, metric_date, spend")
        .eq("client_id", client.id)
        .eq("source", "meta")
        .eq("entity_level", "ad")
        .gte("metric_date", dateBounds.minDay)
        .lte("metric_date", dateBounds.maxDay);
      if (cancelled) return;
      setEntitySpendRows(
        (data ?? []).map((r) => ({
          entity_id: String(r.entity_id),
          metric_date: String(r.metric_date),
          spend: Number(r.spend ?? 0),
        })),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [client.id, dateBounds]);

  const metaForRange = useMemo(() => {
    if (!dateBounds) return overview.windowRows;
    const filtered = overview.allRows.filter(
      (r) => r.metric_date >= dateBounds.minDay && r.metric_date <= dateBounds.maxDay,
    );
    return filtered.length > 0 ? filtered : overview.windowRows;
  }, [dateBounds, overview.allRows, overview.windowRows]);

  const roas = useMemo(
    () =>
      computeWebMetaRoas({
        webDaily,
        metaDaily: metaForRange,
        campaigns: client.dossier?.activeCampaigns ?? [],
        entitySpendRows,
        excludeShipping,
      }),
    [webDaily, metaForRange, client.dossier?.activeCampaigns, entitySpendRows, excludeShipping],
  );

  const badge = roasStatus(roas.realRoas);

  const ribbonData = useMemo(
    () =>
      roas.dailySeries.map((pt) => {
        const value =
          metric === "roas"
            ? Number((pt.dailyRoas ?? 0).toFixed(2))
            : metric === "webSales"
              ? pt.webSales
              : pt.metaSpend;
        const subtitle =
          metric === "roas"
            ? `Web ${formatMoney(pt.webSales, currency)} · Meta ${formatMoney(pt.metaSpend, currency)}`
            : metric === "webSales"
              ? `${pt.webOrders} órd. · Meta ${formatMoney(pt.metaSpend, currency)}`
              : `Web ${formatMoney(pt.webSales, currency)}${pt.dailyRoas != null ? ` · ${pt.dailyRoas.toFixed(2)}x` : ""}`;
        return {
          label: formatShortDate(pt.day),
          value,
          subtitle,
          changeCount: overview.changesByDate[pt.day] ?? 0,
        };
      }),
    [roas.dailySeries, metric, currency, overview.changesByDate],
  );

  return (
    <section className="rounded-[24px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-primary)]">
            <Scale className="size-3.5 text-[var(--ui-accent-ink)]" aria-hidden />
            ROAS preciso · Meta &amp; Web ({rangeLabel})
          </h3>
          <p className="text-[11px] text-[var(--text-muted)]">
            Cruce real entre inversión en Meta Ads y ventas pagadas de Tiendanube en el mismo período
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {roas.webShippingTotal > 0 && (
            <SlidingGroup
              role="group"
              aria-label="Base de cálculo de ventas"
              className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-0.5 text-[10px] font-bold"
            >
              <button
                type="button"
                aria-pressed={excludeShipping}
                onClick={() => setExcludeShipping(true)}
                className="ui-option rounded-md px-2 py-0.5 cursor-pointer"
                title="Usa subtotal de productos sin envíos (más preciso para ROAS)"
              >
                Sin envíos
              </button>
              <button
                type="button"
                aria-pressed={!excludeShipping}
                onClick={() => setExcludeShipping(false)}
                className="ui-option rounded-md px-2 py-0.5 cursor-pointer"
                title="Incluye el costo de envío en las ventas"
              >
                Con envíos
              </button>
            </SlidingGroup>
          )}

          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold"
            style={{
              borderColor: `color-mix(in srgb, ${badge.color} 40%, transparent)`,
              backgroundColor: `color-mix(in srgb, ${badge.color} 12%, transparent)`,
              color: `color-mix(in srgb, ${badge.color} 78%, var(--text-primary))`,
            }}
          >
            <span
              className="size-1.5 rounded-full"
              style={{ backgroundColor: badge.color }}
              aria-hidden
            />
            {badge.label}
          </span>
        </div>
      </div>

      {overview.loading ? (
        <p className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <Loader2 className="size-3.5 animate-spin" />
          Calculando cruce Meta &amp; Web…
        </p>
      ) : !roas.hasMetaData ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 p-4 text-xs text-[var(--text-muted)]">
          No hay gasto registrado de Meta Ads en este período para cruzar con las ventas web.
          Vinculá la cuenta de Meta o ampliá el rango temporal.
        </div>
      ) : (
        <>
          {/* Lectura ejecutiva en criollo */}
          {roas.realRoas != null && (
            <p className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3.5 py-2 text-xs text-[var(--text-secondary)]">
              Por cada <strong className="font-extrabold text-[var(--text-primary)]">$1</strong> invertido
              en Meta Ads entraron{" "}
              <strong className="font-extrabold text-[var(--text-primary)] tabular-nums">
                ${formatRoasPesos(roas.realRoas)}
              </strong>{" "}
              en ventas pagadas
              {roas.revenueExcludesShipping ? " (subtotal de productos, sin envíos)" : ""}.
            </p>
          )}

          {/* 5 KPIs clave del ROAS real */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {/* ROAS Real (MER) */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5">
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                ROAS real (MER)
              </p>
              <p className="mt-1 text-base font-extrabold tabular-nums text-[var(--text-primary)]">
                {roas.realRoas != null ? `${roas.realRoas.toFixed(2)}x` : "—"}
              </p>
              <p className="mt-0.5 text-[9.5px] text-[var(--text-muted)] tabular-nums">
                {roas.salesOnlyRoas != null
                  ? `Solo Ventas: ${roas.salesOnlyRoas.toFixed(2)}x`
                  : roas.metaReportedRoas != null
                    ? `Meta reporta ${roas.metaReportedRoas.toFixed(2)}x`
                    : "Sin atribución píxel"}
              </p>
              {roas.salesOnlyRoas != null && roas.metaReportedRoas != null && (
                <p className="text-[9px] text-[var(--text-muted)] tabular-nums">
                  Meta reporta {roas.metaReportedRoas.toFixed(2)}x
                </p>
              )}
            </div>

            {/* Gasto Meta */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5">
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Gasto Meta ({rangeLabel})
              </p>
              <p className="mt-1 text-base font-extrabold tabular-nums text-[var(--text-primary)] truncate">
                {formatMoney(roas.metaSpend, currency)}
              </p>
              {roas.adSpendSharePct != null && (
                <p className="mt-0.5 text-[9.5px] text-[var(--text-muted)] tabular-nums">
                  {roas.adSpendSharePct.toFixed(1)}% de las ventas
                </p>
              )}
            </div>

            {/* Ventas Web */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5">
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Ventas web
              </p>
              <p className="mt-1 text-base font-extrabold tabular-nums text-[var(--text-primary)] truncate">
                {formatMoney(roas.webRevenue, currency)}
              </p>
              <p className="mt-0.5 text-[9.5px] text-[var(--text-muted)] tabular-nums">
                {roas.webOrders} {roas.webOrders === 1 ? "orden" : "órdenes"} ·{" "}
                {roas.revenueExcludesShipping ? "sin envíos" : "con envíos"}
              </p>
            </div>

            {/* CAC / Orden real */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5">
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                CAC / orden real
              </p>
              <p className="mt-1 text-base font-extrabold tabular-nums text-[var(--text-primary)] truncate">
                {roas.realCpa != null ? formatMoney(roas.realCpa, currency) : "—"}
              </p>
              <p className="mt-0.5 text-[9.5px] text-[var(--text-muted)] tabular-nums">
                {roas.metaPurchases > 0
                  ? `${roas.metaPurchases} compras atribuibles`
                  : "Sobre órdenes totales web"}
              </p>
            </div>

            {/* Neto post-pauta */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5">
              <p className="text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Neto post-pauta
              </p>
              <p
                className={`mt-1 text-base font-extrabold tabular-nums truncate ${
                  roas.netAfterAds >= 0
                    ? "text-emerald-700 dark:text-emerald-300"
                    : "text-rose-700 dark:text-rose-300"
                }`}
              >
                {formatMoney(roas.netAfterAds, currency)}
              </p>
              <p className="mt-0.5 text-[9.5px] text-[var(--text-muted)]">
                Antes de costo de mercadería
              </p>
            </div>
          </div>

          {/* Gráfico interactivo diario ROAS / Ventas / Gasto */}
          {ribbonData.length > 0 && (
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/45 p-3.5">
              <ActivityRibbon
                embedded
                data={ribbonData}
                label={
                  metric === "roas"
                    ? `ROAS real diario (${rangeLabel})`
                    : metric === "webSales"
                      ? `Ventas web diarias (${rangeLabel})`
                      : `Gasto Meta diario (${rangeLabel})`
                }
                unit={metric === "roas" ? "" : currency}
                color={
                  metric === "roas"
                    ? "#8B5CF6"
                    : metric === "webSales"
                      ? "#22C55E"
                      : "#3B82F6"
                }
                height={108}
                formatValue={
                  metric === "roas"
                    ? (n) => `${n.toFixed(2)}x`
                    : (n) => formatMoney(n, currency)
                }
                headerRight={
                  <SlidingGroup
                    role="group"
                    aria-label="Métrica ROAS"
                    className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-0.5 text-[10px] font-bold"
                  >
                    {(
                      [
                        ["roas", "ROAS"],
                        ["webSales", "Ventas"],
                        ["metaSpend", "Gasto"],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={metric === id}
                        onClick={() => setMetric(id)}
                        className="ui-option rounded-md px-2 py-0.5 cursor-pointer"
                      >
                        {label}
                      </button>
                    ))}
                  </SlidingGroup>
                }
              />
            </div>
          )}

          {/* ¿En qué se gastó la pauta? */}
          {roas.spendByObjective.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                  {roas.spendByObjectivePeriod === "range"
                    ? `En qué se gastó la pauta (por objetivo · ${rangeLabel})`
                    : "En qué se gastó la pauta (por objetivo · últimos 7 días)"}
                </p>
                <span className="font-mono text-[10px] font-bold tabular-nums text-[var(--text-muted)]">
                  Subtotal {roas.spendByObjectivePeriod === "range" ? rangeLabel : "7d"}:{" "}
                  {formatMoney(roas.spendByObjectiveTotal, currency)}
                </span>
              </div>
              <div className="space-y-1.5">
                {roas.spendByObjective.map((row) => (
                  <div key={row.objective} className="flex items-center gap-2.5 text-[11px]">
                    <span className="w-36 shrink-0 truncate font-semibold text-[var(--text-primary)]">
                      {row.objective}
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-muted)]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(4, row.sharePct)}%`,
                          background: "linear-gradient(90deg, #8B5CF6 0%, #3B82F6 100%)",
                        }}
                      />
                    </div>
                    <span className="w-20 shrink-0 text-right font-mono text-[10px] font-bold tabular-nums text-[var(--text-primary)]">
                      {formatMoney(row.spend, currency)}
                    </span>
                    <span className="w-10 shrink-0 text-right font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                      {row.sharePct.toFixed(0)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
