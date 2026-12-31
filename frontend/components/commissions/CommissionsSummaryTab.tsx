"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import type { CommissionRates } from "@/lib/types";
import { MOTION_EASING } from "@/lib/motion/presets";
import { formatArs, type CommissionLineItem } from "@/lib/commissions/exportCommissions";

export interface RateFieldDef {
  key: keyof CommissionRates;
  label: string;
  group: "core" | "extra" | "service";
}

export const COMMISSION_RATE_FIELDS: RateFieldDef[] = [
  { key: "pub", label: "Publicación (PUB)", group: "core" },
  { key: "dis", label: "Diseño (DIS)", group: "core" },
  { key: "vid", label: "Video (VID)", group: "core" },
  { key: "flyer", label: "Flyer", group: "extra" },
  { key: "carrusel", label: "Carrusel", group: "extra" },
  { key: "mailing", label: "Mailing", group: "extra" },
  { key: "webDev", label: "Desarrollo Web", group: "extra" },
  { key: "otro", label: "Otro trabajo", group: "extra" },
  { key: "webMaint", label: "Mantenimiento Web (base)", group: "service" },
  { key: "marketing", label: "Marketing / Ads (base)", group: "service" },
  { key: "serviceDefault", label: "Otros servicios (base)", group: "service" },
];

interface CommissionsSummaryTabProps {
  periodLabel: string;
  lines: CommissionLineItem[];
  servicesCount: number;
  servicesSum: number;
  commissionsTotal: number;
  extrasCount: number;
  extrasSum: number;
  grandTotal: number;
  currentRatesForm: Record<keyof CommissionRates, string>;
  onChangeRate: (key: keyof CommissionRates, value: string) => void;
  onSaveRates: (e: React.FormEvent) => void;
  rateNotice: string;
}

export function CommissionsSummaryTab({
  periodLabel,
  lines,
  servicesCount,
  servicesSum,
  commissionsTotal,
  extrasCount,
  extrasSum,
  grandTotal,
  currentRatesForm,
  onChangeRate,
  onSaveRates,
  rateNotice,
}: CommissionsSummaryTabProps) {
  const [showAllRates, setShowAllRates] = useState(false);

  const coreLines = lines.filter((l) => l.core);
  const secondaryLines = lines.filter((l) => !l.core && (l.qty > 0 || l.subtotal > 0));
  const coreFields = COMMISSION_RATE_FIELDS.filter((f) => f.group === "core");
  const secondaryFields = COMMISSION_RATE_FIELDS.filter((f) => f.group !== "core");

  return (
    <motion.div
      key="commissions-summary"
      initial={{ opacity: 0.65, y: 3 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0.65 }}
      transition={{ duration: 0.2, ease: MOTION_EASING.editorial }}
      className="space-y-4"
    >
      {/* KPI strip: Publicaciones × $, Diseño × $, Video × $, Adicionales, Total */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {coreLines.map((line) => (
          <div
            key={line.id}
            className="rounded-2xl ui-panel p-4 flex flex-col gap-1"
          >
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              {line.label}
            </span>
            <span className="font-mono text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
              {formatArs(line.subtotal)}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
              {line.qty} × {formatArs(line.unitRate)}
            </span>
          </div>
        ))}
        <div className="rounded-2xl ui-panel p-4 flex flex-col gap-1">
          <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Adicionales
          </span>
          <span className="font-mono text-lg font-extrabold tabular-nums text-[var(--text-primary)]">
            {formatArs(extrasSum)}
          </span>
          <span className="text-[11px] text-[var(--text-secondary)]">
            {extrasCount} {extrasCount === 1 ? "ítem cargado" : "ítems cargados"}
          </span>
        </div>
        <div className="col-span-2 sm:col-span-1 rounded-2xl border border-[var(--text-primary)]/15 bg-[var(--bg-surface-strong)] p-4 flex flex-col gap-1">
          <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            Total Honorarios
          </span>
          <span className="font-mono text-xl font-extrabold tabular-nums text-[var(--text-primary)]">
            {formatArs(grandTotal)}
          </span>
          <span className="text-[11px] text-[var(--text-secondary)]">
            {periodLabel}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-[24px] ui-panel p-5 space-y-4">
          <h2 className="font-editorial text-lg font-bold text-[var(--text-primary)]">
            Liquidación · {periodLabel}
          </h2>
          <div className="divide-y divide-[var(--border-subtle)] text-xs">
            {coreLines.map((line) => (
              <div key={line.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-bold text-[var(--text-primary)]">{line.label}</span>
                  <span className="ml-2 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">
                    {line.qty} × {formatArs(line.unitRate)}
                  </span>
                </div>
                <span className="font-mono font-bold tabular-nums text-[var(--text-primary)]">
                  {formatArs(line.subtotal)}
                </span>
              </div>
            ))}

            {secondaryLines.map((line) => (
              <div key={line.id} className="py-2 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[var(--text-primary)]">{line.label}</span>
                  <span className="ml-2 font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                    {line.qty} × {formatArs(line.unitRate)}
                  </span>
                </div>
                <span className="font-mono font-bold tabular-nums text-[var(--text-primary)]">
                  {formatArs(line.subtotal)}
                </span>
              </div>
            ))}

            {(servicesCount > 0 || servicesSum > 0) && (
              <div className="py-2.5 flex items-center justify-between gap-2">
                <span className="text-[var(--text-primary)]">
                  Servicios activos de clientes ({servicesCount})
                </span>
                <span className="font-mono font-bold tabular-nums text-[var(--text-primary)]">
                  {formatArs(servicesSum)}
                </span>
              </div>
            )}

            <div className="py-2.5 flex items-center justify-between font-bold text-[var(--text-primary)]">
              <span>Subtotal Comisiones + Servicios</span>
              <span className="font-mono tabular-nums">{formatArs(commissionsTotal)}</span>
            </div>

            <div className="py-2.5 flex items-center justify-between text-[var(--text-primary)]">
              <span>Trabajos Adicionales ({extrasCount})</span>
              <span className="font-mono font-bold tabular-nums">{formatArs(extrasSum)}</span>
            </div>

            <div className="pt-3 flex items-center justify-between text-base font-extrabold text-[var(--text-primary)]">
              <span>Total Honorarios</span>
              <span className="font-mono tabular-nums">{formatArs(grandTotal)}</span>
            </div>
          </div>
        </div>

        <form
          onSubmit={onSaveRates}
          className="lg:col-span-5 rounded-[24px] ui-panel p-5 space-y-3"
        >
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
            Tarifa unitaria fija (ARS)
          </h2>

          <div className="space-y-2.5">
            {coreFields.map(({ key, label }) => (
              <div key={key} className="flex items-center justify-between gap-3">
                <label className="text-xs font-bold text-[var(--text-primary)]" htmlFor={`rate-${key}`}>
                  {label}
                </label>
                <div className="relative w-36 shrink-0">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-[var(--text-muted)]">
                    $
                  </span>
                  <input
                    id={`rate-${key}`}
                    type="number"
                    min={0}
                    value={currentRatesForm[key]}
                    onChange={(e) => onChangeRate(key, e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-6 pr-2.5 py-1.5 text-right text-xs font-mono font-bold tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowAllRates((prev) => !prev)}
            className="flex w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] px-3 py-2 text-[11px] font-bold text-[var(--text-secondary)] cursor-pointer hover:text-[var(--text-primary)]"
          >
            <span>Otros tipos y servicios ({secondaryFields.length})</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${showAllRates ? "rotate-180" : ""}`}
            />
          </button>

          {showAllRates && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[260px] overflow-y-auto px-0.5 py-1">
              {secondaryFields.map(({ key, label }) => (
                <div key={key}>
                  <label
                    className="block text-[10.5px] font-bold text-[var(--text-secondary)] mb-1 truncate"
                    title={label}
                    htmlFor={`rate-${key}`}
                  >
                    {label}
                  </label>
                  <input
                    id={`rate-${key}`}
                    type="number"
                    min={0}
                    value={currentRatesForm[key]}
                    onChange={(e) => onChangeRate(key, e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-mono tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
              ))}
            </div>
          )}

          <button
            type="submit"
            className="w-full rounded-xl bg-[var(--accent-primary)] text-[var(--accent-on-primary,#fff)] py-2 text-xs font-bold cursor-pointer transition-opacity hover:opacity-90"
          >
            Guardar tarifas
          </button>
          {rateNotice && (
            <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
              {rateNotice}
            </p>
          )}
        </form>
      </div>
    </motion.div>
  );
}
