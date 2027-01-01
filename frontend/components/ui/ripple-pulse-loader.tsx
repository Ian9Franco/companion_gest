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
  /** Controla si el beam líquido está emitiendo activamente. */
  active?: boolean;
  /** @deprecated Usar `active`. Se mantiene por compatibilidad. */
  pulseKey?: number;
  /** Respeta prefers-reduced-motion con borde estático sutil. */
  reducedMotion?: boolean;
  /** Variante cromática según el evento. */
  tone?: RippleTone;
  /** @deprecated Sin efecto en el modo liquid beam continuo. */
  waves?: number;
  className?: string;
}

/**
 * Beam líquido perimetral para la Dynamic Island.
 * Emite un borde cónico fluido con resplandor suave y una onda líquida
 * contenida (sin recortarse en el borde superior) mientras existan
 * notificaciones sin ver. Se desvanece al abrir las notificaciones.
 */
export function IslandRippleAura({
  active,
  pulseKey,
  reducedMotion = false,
  tone = "info",
  className,
}: IslandRippleAuraProps) {
  const isActive = active ?? (pulseKey !== undefined && pulseKey > 0);
  const color = TONE_COLOR[tone];

  return (
    <div
      aria-hidden="true"
      data-beam-active={isActive ? "1" : "0"}
      className={cn(
        "island-liquid-beam pointer-events-none absolute inset-0 overflow-visible rounded-[inherit]",
        isActive ? "is-active" : "",
        reducedMotion ? "is-reduced" : "",
        className,
      )}
      style={{ "--ripple-color": color } as React.CSSProperties}
    >
      <span className="island-liquid-beam-aura pointer-events-none absolute rounded-[inherit]" />
      <span className="island-liquid-beam-ring pointer-events-none absolute rounded-[inherit]" />
      <span className="island-liquid-beam-wave pointer-events-none absolute inset-0 rounded-[inherit]" />
    </div>
  );
}

export { RipplePulseLoader as Component };
