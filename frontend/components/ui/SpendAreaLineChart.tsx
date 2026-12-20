"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";

export interface TimeSeriesPoint {
  date: string;
  value: number;
  subtitle?: string;
}

interface SpendAreaLineChartProps {
  points: TimeSeriesPoint[];
  formatValue: (n: number) => string;
  accent?: string;
  mode?: "area" | "line";
  height?: number;
}

/**
 * Convierte una lista de coordenadas en una curva Bézier cúbica suave (Catmull-Rom simplificada).
 */
function buildSmoothPath(coords: { x: number; y: number }[]): string {
  if (coords.length === 0) return "";
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let d = `M ${coords[0].x.toFixed(2)} ${coords[0].y.toFixed(2)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[Math.max(0, i - 1)];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[Math.min(coords.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return d;
}

/**
 * Gráfico SVG reutilizable de **Área / Línea** para evolución temporal de gastos.
 * - Curva suave con gradiente translúcido debajo.
 * - Animación de trazado progresivo (`pathLength: 0 -> 1`).
 * - Tooltip y guía vertical al pasar el cursor por cada día.
 * - Sin dependencias externas y adaptado a día/noche.
 */
export function SpendAreaLineChart({
  points,
  formatValue,
  accent = "#3B82F6",
  mode = "area",
  height = 176,
}: SpendAreaLineChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const chart = useMemo(() => {
    const vbWidth = 680;
    const vbHeight = height;
    const padLeft = 58;
    const padRight = 18;
    const padTop = 18;
    const padBottom = 28;
    const plotW = vbWidth - padLeft - padRight;
    const plotH = vbHeight - padTop - padBottom;

    const maxVal = Math.max(1, ...points.map((p) => p.value));
    // Redondeo amable para la línea guía superior.
    const niceMax = maxVal * 1.12;

    const coords = points.map((p, i) => {
      const x =
        points.length === 1
          ? padLeft + plotW / 2
          : padLeft + (i / (points.length - 1)) * plotW;
      const y = padTop + plotH - (p.value / niceMax) * plotH;
      return { x, y, point: p };
    });

    const linePath = buildSmoothPath(coords);
    const areaPath =
      coords.length > 0
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(2)} ${(padTop + plotH).toFixed(2)} L ${coords[0].x.toFixed(2)} ${(padTop + plotH).toFixed(2)} Z`
        : "";

    const ticks = [0, 0.5, 1].map((t) => ({
      y: padTop + plotH - t * plotH,
      label: formatValue(Math.round(niceMax * t)),
    }));

    return { vbWidth, vbHeight, padLeft, padTop, plotW, plotH, coords, linePath, areaPath, ticks };
  }, [points, height, formatValue]);

  const gradientId = useMemo(
    () => `spend-area-grad-${accent.replace("#", "")}`,
    [accent],
  );

  const hovered = hoveredIdx != null ? chart.coords[hoveredIdx] ?? null : null;
  const labelEvery = points.length > 14 ? Math.ceil(points.length / 7) : 1;

  return (
    <div className="relative w-full select-none">
      <svg
        viewBox={`0 0 ${chart.vbWidth} ${chart.vbHeight}`}
        className="h-44 w-full overflow-visible sm:h-48"
        onMouseLeave={() => setHoveredIdx(null)}
        role="img"
        aria-label="Evolución diaria de gasto"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={accent} stopOpacity="0.34" />
            <stop offset="100%" stopColor={accent} stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {/* Líneas guía horizontales + eje Y */}
        {chart.ticks.map((tick, i) => (
          <g key={i}>
            <line
              x1={chart.padLeft}
              y1={tick.y}
              x2={chart.vbWidth - 18}
              y2={tick.y}
              stroke="var(--border-subtle)"
              strokeDasharray={i === 0 ? undefined : "4 4"}
              strokeWidth={1}
            />
            <text
              x={chart.padLeft - 8}
              y={tick.y + 3}
              textAnchor="end"
              className="fill-[var(--text-muted)] font-mono text-[10px]"
            >
              {tick.label}
            </text>
          </g>
        ))}

        {/* Área translúcida */}
        {mode === "area" && chart.areaPath && (
          <motion.path
            key={`area-${points.length}-${points[0]?.date}`}
            d={chart.areaPath}
            fill={`url(#${gradientId})`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
          />
        )}

        {/* Línea principal suave */}
        {chart.linePath && (
          <motion.path
            key={`line-${points.length}-${points[0]?.date}`}
            d={chart.linePath}
            fill="none"
            stroke={accent}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0, opacity: 0.4 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          />
        )}

        {/* Guía vertical al hacer hover */}
        {hovered && (
          <line
            x1={hovered.x}
            y1={chart.padTop}
            x2={hovered.x}
            y2={chart.padTop + chart.plotH}
            stroke={accent}
            strokeDasharray="3 3"
            strokeOpacity={0.55}
            strokeWidth={1.2}
          />
        )}

        {/* Puntos interactivos + etiquetas eje X */}
        {chart.coords.map((c, idx) => {
          const isHovered = idx === hoveredIdx;
          const showLabel = idx % labelEvery === 0 || idx === chart.coords.length - 1;
          return (
            <g key={c.point.date}>
              {showLabel && (
                <text
                  x={c.x}
                  y={chart.vbHeight - 6}
                  textAnchor="middle"
                  className="fill-[var(--text-muted)] font-mono text-[9.5px]"
                >
                  {c.point.date.slice(5)}
                </text>
              )}
              {(mode === "line" || isHovered || points.length <= 10) && (
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isHovered ? 5 : 3}
                  fill="var(--bg-surface)"
                  stroke={accent}
                  strokeWidth={isHovered ? 2.5 : 2}
                  className="transition-all duration-150"
                />
              )}
              {/* Área invisible amplia para facilitar el hover */}
              <rect
                x={c.x - Math.max(10, chart.plotW / Math.max(1, points.length) / 2)}
                y={chart.padTop}
                width={Math.max(20, chart.plotW / Math.max(1, points.length))}
                height={chart.plotH}
                fill="transparent"
                onMouseEnter={() => setHoveredIdx(idx)}
                className="cursor-crosshair"
              />
            </g>
          );
        })}
      </svg>

      {/* Tooltip flotante adaptado al theme */}
      {hovered && (
        <div
          style={{
            left: `${Math.min(82, Math.max(18, (hovered.x / chart.vbWidth) * 100))}%`,
            top: `${Math.max(0, (hovered.y / chart.vbHeight) * 100 - 16)}%`,
          }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-full rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[10.5px] shadow-[var(--shadow-float)] whitespace-nowrap"
        >
          <p className="font-mono text-[9.5px] font-bold text-[var(--text-muted)]">
            {hovered.point.date}
          </p>
          <p className="font-extrabold text-[var(--text-primary)] tabular-nums">
            {formatValue(hovered.point.value)}
          </p>
          {hovered.point.subtitle && (
            <p className="text-[9.5px] text-[var(--text-secondary)]">{hovered.point.subtitle}</p>
          )}
        </div>
      )}
    </div>
  );
}
