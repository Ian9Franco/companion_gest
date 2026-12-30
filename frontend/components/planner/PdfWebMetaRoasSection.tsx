"use client";

import React, { useEffect, useMemo, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import {
  computeWebMetaRoas,
  type MetaDailyInput,
  type MetaEntitySpendInput,
  type WebDailyInput,
} from "@/lib/meta/webMetaRoas";
import type { Client } from "@/lib/types";

interface PdfWebMetaRoasSectionProps {
  client: Client;
  monthIndex: number; // 0..11
  monthLabel: string;
  year: number;
  borderColor: string;
  accentBg: string;
  accentFg: string;
}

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

/**
 * Bloque ejecutivo para el PDF del cliente:
 * muestra únicamente los 4 KPIs claros de Tiendanube + Meta Ads y la distribución
 * de inversión por objetivo, sin ruido técnico interno.
 */
export function PdfWebMetaRoasSection({
  client,
  monthIndex,
  monthLabel,
  year,
  borderColor,
  accentBg,
  accentFg,
}: PdfWebMetaRoasSectionProps) {
  const [webDaily, setWebDaily] = useState<WebDailyInput[]>([]);
  const [metaDaily, setMetaDaily] = useState<MetaDailyInput[]>([]);
  const [entitySpend, setEntitySpend] = useState<MetaEntitySpendInput[]>([]);
  const [currency, setCurrency] = useState("ARS");
  const [loaded, setLoaded] = useState(false);

  const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, "0")}`;
  const monthStart = `${monthPrefix}-01`;
  const monthEnd = new Date(Date.UTC(year, monthIndex + 1, 0)).toISOString().slice(0, 10);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      setLoaded(false);
      try {
        // 1) Métricas Tiendanube (desde caché API)
        const tnRes = await fetch(
          `/api/clients/${encodeURIComponent(client.id)}/tiendanube/metrics`,
          { cache: "no-store" },
        );
        if (!tnRes.ok) {
          if (!cancelled) setLoaded(true);
          return;
        }
        const tnJson = (await tnRes.json()) as {
          connected?: boolean;
          metrics?: WebDailyInput[];
        };
        if (!tnJson.connected || !Array.isArray(tnJson.metrics)) {
          if (!cancelled) {
            setWebDaily([]);
            setLoaded(true);
          }
          return;
        }

        const monthWeb = tnJson.metrics.filter((m) => m.day.startsWith(monthPrefix));
        const cur = monthWeb[0]?.currency ?? tnJson.metrics[0]?.currency ?? "ARS";

        // 2) Gasto diario Meta Ads en el mismo mes
        let nextMeta: MetaDailyInput[] = [];
        let nextEntity: MetaEntitySpendInput[] = [];
        if (isSupabaseConfigured()) {
          const supabase = getSupabaseClient();
          if (supabase) {
            const [{ data: metaRows }, { data: entRows }] = await Promise.all([
              supabase
                .from("client_ad_metrics_daily")
                .select("metric_date,spend,roas,purchase_value,clicks")
                .eq("client_id", client.id)
                .eq("source", "meta")
                .gte("metric_date", monthStart)
                .lte("metric_date", monthEnd),
              supabase
                .from("client_ad_entity_metrics_daily")
                .select("entity_id,metric_date,spend")
                .eq("client_id", client.id)
                .eq("source", "meta")
                .eq("entity_level", "ad")
                .gte("metric_date", monthStart)
                .lte("metric_date", monthEnd),
            ]);
            nextMeta = (metaRows ?? []).map((r) => ({
              metric_date: String(r.metric_date),
              spend: Number(r.spend ?? 0),
              roas: r.roas != null ? Number(r.roas) : null,
              purchase_value: r.purchase_value != null ? Number(r.purchase_value) : null,
              purchases: 0,
              clicks: Number(r.clicks ?? 0),
            }));
            nextEntity = (entRows ?? []).map((r) => ({
              entity_id: String(r.entity_id),
              metric_date: String(r.metric_date),
              spend: Number(r.spend ?? 0),
            }));
          }
        }

        if (!cancelled) {
          setWebDaily(monthWeb);
          setMetaDaily(nextMeta);
          setEntitySpend(nextEntity);
          setCurrency(cur);
          setLoaded(true);
        }
      } catch {
        if (!cancelled) setLoaded(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [client.id, monthPrefix, monthStart, monthEnd]);

  const roas = useMemo(
    () =>
      computeWebMetaRoas({
        webDaily,
        metaDaily,
        campaigns: client.dossier?.activeCampaigns ?? [],
        entitySpendRows: entitySpend,
        excludeShipping: true,
      }),
    [webDaily, metaDaily, client.dossier?.activeCampaigns, entitySpend],
  );

  // Solo renderizamos si hay datos reales de Tiendanube + Meta Ads en el período.
  if (!loaded || !roas.hasMetaData || roas.webRevenue <= 0) {
    return null;
  }

  return (
    <div className="pdf-keep-together space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-editorial text-xs font-extrabold uppercase tracking-wider text-[#5C5A55]">
          Retorno Web &amp; Pauta (ROAS) · {monthLabel} {year}
        </h3>
        {roas.realRoas != null && (
          <span
            className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold tabular-nums"
            style={{ backgroundColor: accentBg, color: accentFg }}
          >
            ROAS real {roas.realRoas.toFixed(2)}x
          </span>
        )}
      </div>

      {roas.realRoas != null && (
        <p
          className="rounded-xl border bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#5C5A55]"
          style={{ borderColor }}
        >
          Por cada <strong className="font-extrabold text-[#141413]">$1</strong> invertido en
          pauta entraron{" "}
          <strong className="font-extrabold text-[#141413] tabular-nums">
            ${formatRoasPesos(roas.realRoas)}
          </strong>{" "}
          en ventas pagadas en la tienda
          {roas.revenueExcludesShipping ? " (subtotal de productos, sin envíos)" : ""}.
        </p>
      )}

      {/* 4 KPIs ejecutivos para el cliente */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div
          className="rounded-xl border bg-white p-3 space-y-0.5"
          style={{ borderColor }}
        >
          <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#5C5A55]">
            Ventas pagadas
          </p>
          <p className="text-base font-extrabold tabular-nums text-[#141413]">
            {formatMoney(roas.webRevenue, currency)}
          </p>
          <p className="text-[10px] text-[#5C5A55] tabular-nums">
            {roas.webOrders} {roas.webOrders === 1 ? "orden" : "órdenes"} · Ticket{" "}
            {formatMoney(roas.avgTicket, currency)}
          </p>
        </div>

        <div
          className="rounded-xl border bg-white p-3 space-y-0.5"
          style={{ borderColor }}
        >
          <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#5C5A55]">
            Inversión Meta + ROAS
          </p>
          <p className="text-base font-extrabold tabular-nums text-[#141413]">
            {formatMoney(roas.metaSpend, currency)}
          </p>
          <p className="text-[10px] font-bold text-[#141413] tabular-nums">
            ROAS real: {roas.realRoas != null ? `${roas.realRoas.toFixed(2)}x` : "—"}
          </p>
        </div>

        <div
          className="rounded-xl border bg-white p-3 space-y-0.5"
          style={{ borderColor }}
        >
          <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#5C5A55]">
            Incidencia y CAC
          </p>
          <p className="text-base font-extrabold tabular-nums text-[#141413]">
            {roas.adSpendSharePct != null ? `${roas.adSpendSharePct.toFixed(1)}%` : "—"}
          </p>
          <p className="text-[10px] text-[#5C5A55] tabular-nums">
            Costo real / orden:{" "}
            {roas.realCpa != null ? formatMoney(roas.realCpa, currency) : "—"}
          </p>
        </div>

        <div
          className="rounded-xl border bg-white p-3 space-y-0.5"
          style={{ borderColor }}
        >
          <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#5C5A55]">
            Neto post-pauta
          </p>
          <p className="text-base font-extrabold tabular-nums text-[#141413]">
            {formatMoney(roas.netAfterAds, currency)}
          </p>
          <p className="text-[10px] text-[#5C5A55]">
            Antes de costo de mercadería
          </p>
        </div>
      </div>

      {/* Distribución de la inversión por objetivo */}
      {roas.spendByObjective.length > 0 && (
        <div
          className="rounded-xl border bg-[#FAF8F3]/70 p-3 space-y-2"
          style={{ borderColor }}
        >
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#5C5A55]">
            {roas.spendByObjectivePeriod === "range"
              ? `Distribución de la inversión por objetivo (${monthLabel})`
              : "Distribución de la inversión por objetivo (últimos 7 días)"}
          </p>
          <div className="space-y-1.5">
            {roas.spendByObjective.map((row) => (
              <div key={row.objective} className="flex items-center gap-2.5 text-[11px]">
                <span className="w-36 shrink-0 truncate font-semibold text-[#141413]">
                  {row.objective}
                </span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#E6E2D8]">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(4, row.sharePct)}%`,
                      backgroundColor: accentBg,
                    }}
                  />
                </div>
                <span className="w-10 shrink-0 text-right font-mono text-[10px] font-bold tabular-nums text-[#141413]">
                  {row.sharePct.toFixed(0)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
