"use client";

import React from "react";

function cn(...classes: Array<string | undefined | false | null>) {
  return classes.filter(Boolean).join(" ");
}

export type RippleTone = "accent" | "info" | "success" | "warning" | "error";

const TONE_COLOR: Record<RippleTone, string> = {
  accent: "var(--ui-accent, #f59e0b)",
  info: "#38bdf8",
  success: "#22c55e",
  warning: "#f59e0b",
  error: "#ef4444",
};

export interface RipplePulseLoaderProps {
  /** Cantidad de anillos concéntricos emanando. */
  rings?: number;
  /** Color semántico del pulso. */
  tone?: RippleTone;
  /** Tamaño base del contenedor en px (por defecto 96). */
  size?: number;
  /** Icono o marca centrada dentro del pulso. */
  children?: React.ReactNode;
  className?: string;
}

/**
 * Asset reutilizable de pulsos concéntricos inspirado en Ripple Pulse Loader (21st.dev).
 * Compatible con todos los themes, flavors y Liquid Glass; respeta `prefers-reduced-motion`.
 */
export function RipplePulseLoader({
  rings = 4,
  tone = "accent",
  size = 96,
  children,
  className,
}: RipplePulseLoaderProps) {
  const ringArray = Array.from({ length: Math.max(2, Math.min(5, rings)) });
  const color = TONE_COLOR[tone];

  return (
    <div
      className={cn("ripple-pulse-loader relative inline-grid place-items-center", className)}
      style={
        {
          width: size,
          height: size,
          "--ripple-color": color,
        } as React.CSSProperties
      }
      aria-hidden="true"
    >
      {ringArray.map((_, idx) => {
        const inset = (idx / ringArray.length) * 38;
        return (
          <span
            key={idx}
            className="ripple-pulse-ring pointer-events-none absolute rounded-full"
            style={{
              inset: `${inset}%`,
              animationDelay: `${idx * 0.22}s`,
              borderColor: `color-mix(in srgb, ${color} ${Math.max(18, 62 - idx * 10)}%, transparent)`,
              background: `radial-gradient(circle, color-mix(in srgb, ${color} ${Math.max(5, 16 - idx * 3)}%, transparent) 0%, transparent 72%)`,
            }}
          />
        );
      })}
      {children ? (
        <span className="ripple-pulse-core relative z-10 grid place-items-center">
          {children}
        </span>
      ) : null}
    </div>
  );
}

export interface IslandRippleAuraProps {
  /** Key incremental para disparar una nueva ráfaga de pulsos desde la isla. */
  pulseKey: number;
  /** Variante cromática según el evento en tiempo real. */
  tone?: RippleTone;
  /** Cantidad de ondas emanando hacia afuera. */
  waves?: number;
  className?: string;
}

/**
 * Emisor reutilizable de pulsos en tiempo real diseñado para la Dynamic Island.
 * Emana ondas concéntricas hacia afuera cuando termina un proceso en segundo plano,
 * llega un mensaje/cambio de otro usuario o se detecta un error en Meta/Tiendanube.
 */
export function IslandRippleAura({
  pulseKey,
  tone = "accent",
  waves = 3,
  className,
}: IslandRippleAuraProps) {
  if (pulseKey <= 0) return null;
  const color = TONE_COLOR[tone];

  return (
    <div
      key={`island-ripple-${pulseKey}`}
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 overflow-visible rounded-[inherit]",
        className,
      )}
      style={{ "--ripple-color": color } as React.CSSProperties}
    >
      {Array.from({ length: Math.max(1, Math.min(4, waves)) }).map((_, idx) => (
        <span
          key={idx}
          className="island-ripple-wave pointer-events-none absolute inset-0 rounded-[inherit]"
          style={{
            animationDelay: `${idx * 0.24}s`,
            borderColor: `color-mix(in srgb, ${color} 72%, transparent)`,
            boxShadow: `0 0 22px -4px color-mix(in srgb, ${color} 55%, transparent)`,
          }}
        />
      ))}
    </div>
  );
}

export { RipplePulseLoader as Component };
