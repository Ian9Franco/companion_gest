"use client";

import React from "react";

export interface LiquidGlassSurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Intensidad del blur en píxeles (0 a 36). Default 14. */
  frost?: number;
  /** Variante visual: panel principal, tarjeta o píldora flotante. */
  variant?: "stage" | "card" | "pill";
}

/**
 * Superficie reutilizable con acabado Liquid Glass (borde especular, reflejo
 * diagonal suave y transparencia controlada), compatible con modo claro y oscuro.
 */
export function LiquidGlassSurface({
  frost = 14,
  variant = "card",
  className = "",
  style,
  children,
  ...rest
}: LiquidGlassSurfaceProps) {
  const clampedFrost = Math.max(0, Math.min(36, frost));
  const variantClass =
    variant === "stage"
      ? "liquid-glass-stage"
      : variant === "pill"
        ? "liquid-glass-pill"
        : "liquid-glass-card";

  return (
    <div
      className={`liquid-glass-surface ${variantClass} ${className}`.trim()}
      style={
        {
          "--lg-frost": `${clampedFrost}px`,
          ...style,
        } as React.CSSProperties
      }
      {...rest}
    >
      {children}
    </div>
  );
}
