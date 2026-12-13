"use client";

import React from "react";
import { PUBLISH_PLATFORMS, PublishPlatform, TaskItem } from "@/lib/types";

interface DashboardAnalyticsProps {
  monthTasks: TaskItem[];
  monthLabel: string;
  year: number;
}

/**
 * Gráficos compactos de producción mensual (Publicaciones por Plataforma +
 * Distribución de Producción PUB / DIS / VID) derivados en tiempo real del Planificador.
 */
export function DashboardAnalytics({
  monthTasks,
  monthLabel,
  year,
}: DashboardAnalyticsProps) {
  const platformCounts: { id: PublishPlatform; label: string; count: number; published: number }[] =
    PUBLISH_PLATFORMS.map((pl) => {
      const matching = monthTasks.filter(
        (t) =>
          t.platforms.includes(pl.id) ||
          Boolean(t.platformStatuses?.[pl.id])
      );
      const published = matching.filter(
        (t) => t.platformStatuses?.[pl.id] === "publicado" || t.status === "completada"
      ).length;
      return {
        id: pl.id,
        label: pl.label,
        count: matching.length,
        published,
      };
    });

  const maxPlatform = Math.max(1, ...platformCounts.map((p) => p.count));

  const pubTotal = monthTasks.reduce(
    (sum, t) => sum + (t.pubCount ?? (t.platforms.length > 0 ? 1 : 0)),
    0
  );
  const disTotal = monthTasks.reduce(
    (sum, t) =>
      sum +
      (t.disCount ??
        (t.contentType === "Flyer" || t.contentType === "Diseño" || t.contentType === "Carrusel"
          ? 1
          : 0)),
    0
  );
  const vidTotal = monthTasks.reduce(
    (sum, t) => sum + (t.vidCount ?? (t.contentType === "Video" ? 1 : 0)),
    0
  );
  const prodSum = pubTotal + disTotal + vidTotal;

  const slices = [
    { label: "Publicaciones", value: pubTotal, color: "#3B82F6", bg: "#DBEAFE" },
    { label: "Diseños", value: disTotal, color: "#EC4899", bg: "#FCE7F3" },
    { label: "Videos", value: vidTotal, color: "#F59E0B", bg: "#FEF3C7" },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
      {/* Publicaciones por Plataforma */}
      <div className="rounded-[22px] bg-white border border-[#E6E2D8] p-4 shadow-[var(--shadow-card)] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#141413]">
              Publicaciones por plataforma
            </h2>
            <p className="text-[11px] text-[#9A968E]">
              {monthLabel} {year} · barra oscura = publicadas
            </p>
          </div>
          <span className="rounded-lg bg-[#FAF8F3] border border-[#E6E2D8] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#5C5A55]">
            {monthTasks.length} piezas
          </span>
        </div>

        <div className="space-y-2">
          {platformCounts.map((p) => {
            const pct = Math.round((p.count / maxPlatform) * 100);
            const pubPct = p.count > 0 ? Math.round((p.published / p.count) * 100) : 0;
            return (
              <div key={p.id} className="flex items-center gap-2.5 text-xs">
                <span
                  title={p.label}
                  className="w-8 font-mono text-[11px] font-extrabold text-[#141413] shrink-0"
                >
                  {p.id}
                </span>
                <div className="flex-1 h-2.5 rounded-full bg-[#F2EFE9] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#C3D7F7] relative overflow-hidden transition-all"
                    style={{ width: `${p.count > 0 ? Math.max(8, pct) : 0}%` }}
                  >
                    <div
                      className="h-full bg-[#141413] rounded-full transition-all"
                      style={{ width: `${pubPct}%` }}
                    />
                  </div>
                </div>
                <span className="w-10 text-right font-mono text-[11px] font-bold tabular-nums text-[#5C5A55]">
                  {p.count}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Distribución de Producción PUB / DIS / VID */}
      <div className="rounded-[22px] bg-white border border-[#E6E2D8] p-4 shadow-[var(--shadow-card)] flex flex-col justify-between space-y-3">
        <div>
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#141413]">
            Distribución de producción
          </h2>
          <p className="text-[11px] text-[#9A968E]">
            Publicaciones, diseños y videos de {monthLabel} {year}
          </p>
        </div>

        {/* Barra apilada proporcional */}
        <div className="h-4 w-full rounded-full bg-[#F2EFE9] overflow-hidden flex">
          {prodSum > 0 &&
            slices.map((s) =>
              s.value > 0 ? (
                <div
                  key={s.label}
                  title={`${s.label}: ${s.value}`}
                  style={{
                    width: `${(s.value / prodSum) * 100}%`,
                    backgroundColor: s.color,
                  }}
                  className="h-full transition-all"
                />
              ) : null
            )}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {slices.map((s) => {
            const pct = prodSum > 0 ? Math.round((s.value / prodSum) * 100) : 0;
            return (
              <div
                key={s.label}
                className="rounded-xl border border-[#E6E2D8] p-2.5 text-center space-y-0.5"
                style={{ backgroundColor: s.bg }}
              >
                <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#141413]/75">
                  {s.label}
                </p>
                <p className="font-editorial text-xl font-bold text-[#141413] tabular-nums">
                  {s.value}
                </p>
                <p className="text-[10px] font-bold tabular-nums text-[#5C5A55]">
                  {pct}%
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
