"use client";

import React from "react";
import { trackButtonEdge } from "@/lib/trackButtonEdge";

export interface EdgeLightButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "action" | "surface" | "accent" | "subtle";
  size?: "sm" | "md";
  active?: boolean;
}

/**
 * Animación principal reutilizable de la app (inspirada en el hover de miembros de equipo):
 * - Spotlight radial de 1px siguiendo el cursor sobre el borde (`.ui-edge-light` + `trackButtonEdge`)
 * - Transición limpia de superficie según flavor/theme (`.ui-selectable-surface` / `.ui-action`)
 * - Micro-elevación sutil sin desplazamiento magnético.
 */
export const EdgeLightButton = React.forwardRef<
  HTMLButtonElement,
  EdgeLightButtonProps
>(function EdgeLightButton(
  {
    children,
    className = "",
    variant = "surface",
    size = "md",
    active = false,
    disabled,
    onPointerMove,
    ...rest
  },
  ref,
) {
  const sizeClasses =
    size === "sm"
      ? "min-h-8 px-3 py-1.5 text-[11px] gap-1.5 rounded-xl"
      : "min-h-9 px-3.5 py-2 text-xs gap-2 rounded-xl";

  const variantClasses =
    variant === "action"
      ? "ui-action border border-transparent shadow-[var(--ui-shadow-card)]"
      : variant === "accent"
        ? "ui-accent border border-[var(--ui-accent-border)] shadow-[var(--ui-shadow-card)]"
        : variant === "subtle"
          ? "ui-row-control ui-selectable-surface bg-[var(--bg-canvas-alt)]/70 border border-[var(--border-subtle)] text-[var(--text-primary)]"
          : "ui-row-control ui-selectable-surface bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)]";

  return (
    <button
      ref={ref}
      aria-pressed={active || undefined}
      disabled={disabled}
      onPointerMove={(e) => {
        if (!disabled) trackButtonEdge(e);
        onPointerMove?.(e);
      }}
      className={`ui-edge-light relative inline-flex items-center justify-center font-bold select-none cursor-pointer motion-safe:transition-all duration-200 ease-out motion-safe:hover:-translate-y-0.5 motion-safe:active:translate-y-0 disabled:opacity-45 disabled:pointer-events-none ${sizeClasses} ${variantClasses} ${className}`}
      {...rest}
    >
      <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
        {children}
      </span>
    </button>
  );
});

export interface EdgeLightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

/**
 * Contenedor de tarjeta con el borde reactivo al cursor (`.ui-edge-light`)
 * y colorimetría adaptada al theme/flavor activo.
 */
export const EdgeLightCard = React.forwardRef<HTMLDivElement, EdgeLightCardProps>(
  function EdgeLightCard(
    { children, className = "", interactive = true, onPointerMove, ...rest },
    ref,
  ) {
    return (
      <div
        ref={ref}
        onPointerMove={(e) => {
          trackButtonEdge(e);
          onPointerMove?.(e);
        }}
        className={`ui-edge-light ${
          interactive
            ? "ui-selectable-surface motion-safe:transition-transform duration-200 ease-out motion-safe:hover:-translate-y-0.5"
            : ""
        } ${className}`}
        {...rest}
      >
        {children}
      </div>
    );
  },
);
