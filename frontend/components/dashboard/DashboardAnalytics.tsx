"use client";

import React, { useMemo } from "react";
import { motion } from "framer-motion";
import { PUBLISH_PLATFORMS, PublishPlatform, TaskItem } from "@/lib/types";
import { MOTION_EASING } from "@/lib/motion/presets";

interface ProductionMonthContext {
  monthTasks: TaskItem[];
  monthLabel: string;
  year: number;
}

export interface ProductionMonthAnalytics {
  platformCounts: {
    id: PublishPlatform;
    label: string;
    count: number;
    published: number;
  }[];
  maxPlatform: number;
  pubTotal: number;
  disTotal: number;
  vidTotal: number;
  prodSum: number;
  slices: { label: string; value: number; color: string; bg: string; ink: string }[];
}

function computeProductionMonthAnalytics(monthTasks: TaskItem[]): ProductionMonthAnalytics {
  const platformCounts = PUBLISH_PLATFORMS.map((pl) => {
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
    { label: "Publicaciones", value: pubTotal, color: "#193f78", bg: "#DCE6F5", ink: "#122C54" },
    { label: "Diseños", value: disTotal, color: "var(--ui-action-bg)", bg: "color-mix(in srgb, var(--ui-action-bg) 14%, var(--bg-surface))", ink: "var(--text-primary)" },
    { label: "Videos", value: vidTotal, color: "#8B6914", bg: "#F6E9C3", ink: "#5C4408" },
  ];

  return {
    platformCounts,
    maxPlatform,
    pubTotal,
    disTotal,
    vidTotal,
    prodSum,
    slices,
  };
}

export function ProductionSummaryCard({
  monthTasks,
  monthLabel,
  year,
  className = "",
}: ProductionMonthContext & { className?: string }) {
  const { platformCounts, maxPlatform, prodSum, slices } = useMemo(
    () => computeProductionMonthAnalytics(monthTasks),
    [monthTasks]
  );
  const activePlatforms = platformCounts.filter((p) => p.count > 0);
  const emptyCount = platformCounts.length - activePlatforms.length;

  return (
    <div
      className={`rounded-[24px] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-card)] ${className}`}
    >
      <div className="grid grid-cols-1 gap-5 md:grid-cols-12 md:items-center">
        {/* Plataformas con actividad (sin 7 barras en cero) */}
        <div className="md:col-span-6 space-y-2.5">
          {activePlatforms.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              Sin piezas programadas en {monthLabel.toLowerCase()} {year}.
            </p>
          ) : (
            <>
              <div className="space-y-2">
                {activePlatforms.map((p, index) => {
                  const pct = Math.round((p.count / maxPlatform) * 100);
                  const pubPct = p.count > 0 ? Math.round((p.published / p.count) * 100) : 0;
                  return (
                    <div key={p.id} className="flex items-center gap-3 text-xs">
                      <span
                        title={p.label}
                        className="w-7 font-mono text-[11px] font-extrabold text-[var(--text-primary)] shrink-0"
                      >
                        {p.id}
                      </span>
                      <div className="flex-1 h-2.5 rounded-full bg-[var(--bg-canvas-alt)] overflow-hidden">
                        <motion.div
                          className="h-full rounded-full bg-[#C3D2E8] relative overflow-hidden"
                          initial={{ width: 0 }}
                          animate={{ width: `${Math.max(10, pct)}%` }}
                          transition={{
                            duration: 0.5,
                            delay: index * 0.04,
                            ease: MOTION_EASING.editorial,
                          }}
                        >
                          <motion.div
                            className="h-full rounded-full bg-[#193f78]"
                            initial={{ width: 0 }}
                            animate={{ width: `${pubPct}%` }}
                            transition={{
                              duration: 0.4,
                              delay: 0.1 + index * 0.04,
                              ease: MOTION_EASING.editorial,
                            }}
                          />
                        </motion.div>
                      </div>
                      <span className="w-6 text-right font-mono text-xs font-extrabold tabular-nums text-[var(--text-primary)]">
                        {p.count}
                      </span>
                    </div>
                  );
                })}
              </div>
              {emptyCount > 0 && (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Sin piezas en {emptyCount === 1 ? "la otra plataforma" : `las otras ${emptyCount}`}
                </p>
              )}
            </>
          )}
        </div>

        {/* Distribución compacta: Publicaciones · Diseños · Videos */}
        <div className="md:col-span-6 space-y-2.5 md:border-l md:border-[var(--border-subtle)] md:pl-5">
          <div className="flex items-center justify-between gap-2 text-[10.5px] font-bold text-[var(--text-muted)]">
            <span>Publicaciones · Diseños · Videos</span>
            <span className="font-mono tabular-nums text-[var(--text-primary)]">
              {monthTasks.length} {monthTasks.length === 1 ? "pieza" : "piezas"}
            </span>
          </div>

          <div className="h-2.5 w-full rounded-full bg-[var(--bg-canvas-alt)] overflow-hidden flex">
            {prodSum > 0 &&
              slices.map((s, index) =>
                s.value > 0 ? (
                  <motion.div
                    key={s.label}
                    title={`${s.label}: ${s.value}`}
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{
                      duration: 0.45,
                      delay: index * 0.06,
                      ease: MOTION_EASING.editorial,
                    }}
                    style={{
                      width: `${(s.value / prodSum) * 100}%`,
                      backgroundColor: s.color,
                      transformOrigin: "left center",
                    }}
                    className="h-full"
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
                  className="rounded-xl px-2.5 py-2 text-center"
                  style={{ backgroundColor: s.bg, color: s.ink }}
                >
                  <p className="text-[9.5px] font-extrabold uppercase tracking-wide truncate">
                    {s.label}
                  </p>
                  <p className="font-editorial text-lg font-bold tabular-nums leading-tight mt-0.5">
                    {s.value}
                  </p>
                  <p className="text-[10px] font-semibold tabular-nums opacity-80">{pct}%</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PublicacionesPorPlataformaCard({
  monthTasks,
  monthLabel,
  year,
  className = "",
}: ProductionMonthContext & { className?: string }) {
  const { platformCounts, maxPlatform } = useMemo(
    () => computeProductionMonthAnalytics(monthTasks),
    [monthTasks]
  );

  return (
    <div
      className={`rounded-[22px] bg-white border border-[#E6E2D8] p-4 shadow-[var(--shadow-card)] space-y-3 h-full ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#141413]">
            Publicaciones por plataforma
          </h2>
          <p className="text-[11px] text-[var(--text-secondary)]">
            {monthLabel} {year} · azul oscuro = publicadas
          </p>
        </div>
        <span className="rounded-lg bg-[#FAF8F3] border border-[#E6E2D8] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#5C5A55]">
          {monthTasks.length} piezas
        </span>
      </div>

      <div className="space-y-2">
        {platformCounts.map((p, index) => {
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
              <div className="flex-1 h-2.5 rounded-full bg-[var(--bg-canvas-alt)] overflow-hidden">
                <motion.div
                  className="h-full rounded-full bg-[#C3D7F7] relative overflow-hidden"
                  initial={{ width: 0 }}
                  animate={{ width: `${p.count > 0 ? Math.max(8, pct) : 0}%` }}
                  transition={{
                    duration: 0.55,
                    delay: index * 0.04,
                    ease: MOTION_EASING.editorial,
                  }}
                >
                  <motion.div
                    className="h-full bg-[#193f78] rounded-full"
                    initial={{ width: 0 }}
                    animate={{ width: `${pubPct}%` }}
                    transition={{
                      duration: 0.45,
                      delay: 0.12 + index * 0.04,
                      ease: MOTION_EASING.editorial,
                    }}
                  />
                </motion.div>
              </div>
              <span className="w-10 text-right font-mono text-[11px] font-bold tabular-nums text-[#5C5A55]">
                {p.count}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DistribucionProduccionCard({
  monthTasks,
  monthLabel,
  year,
  className = "",
}: ProductionMonthContext & { className?: string }) {
  const { prodSum, slices } = useMemo(
    () => computeProductionMonthAnalytics(monthTasks),
    [monthTasks]
  );

  return (
    <div
      className={`@container rounded-[22px] bg-white border border-[#E6E2D8] p-4 shadow-[var(--shadow-card)] flex flex-col justify-between space-y-3 h-full ${className}`}
    >
      <div>
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#141413]">
          Distribución de producción
        </h2>
        <p className="text-[11px] text-[var(--text-secondary)]">
          Publicaciones, diseños y videos de {monthLabel} {year}
        </p>
      </div>

      <div className="h-4 w-full rounded-full bg-[#F2EFE9] overflow-hidden flex">
        {prodSum > 0 &&
          slices.map((s, index) =>
            s.value > 0 ? (
              <motion.div
                key={s.label}
                title={`${s.label}: ${s.value}`}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{
                  duration: 0.5,
                  delay: index * 0.08,
                  ease: MOTION_EASING.editorial,
                }}
                style={{
                  width: `${(s.value / prodSum) * 100}%`,
                  backgroundColor: s.color,
                  transformOrigin: "left center",
                }}
                className="h-full"
              />
            ) : null
          )}
      </div>

      <div className="grid gap-2 @[350px]:grid-cols-3">
        {slices.map((s, index) => {
          const pct = prodSum > 0 ? Math.round((s.value / prodSum) * 100) : 0;
          return (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: 0.28,
                delay: 0.12 + index * 0.06,
                ease: MOTION_EASING.editorial,
              }}
              className="grid min-w-0 grid-cols-[1fr_auto_auto] items-center gap-2 rounded-xl border border-black/5 px-2 py-1.5 text-center @[350px]:grid-cols-1 @[350px]:gap-0.5 @[350px]:py-2.5"
              style={{ backgroundColor: s.bg, color: s.ink }}
            >
              <p className="text-left text-[10px] font-extrabold uppercase tracking-wide @[350px]:text-center">
                {s.label}
              </p>
              <p className="font-editorial text-base font-bold tabular-nums @[350px]:text-xl">
                {s.value}
              </p>
              <p className="text-[11px] font-bold tabular-nums">
                {pct}%
              </p>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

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
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
      <PublicacionesPorPlataformaCard
        monthTasks={monthTasks}
        monthLabel={monthLabel}
        year={year}
      />
      <DistribucionProduccionCard
        monthTasks={monthTasks}
        monthLabel={monthLabel}
        year={year}
      />
    </div>
  );
}