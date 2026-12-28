"use client";

import React, { useEffect, useRef, useState } from "react";
import { Ferrofluid } from "@/components/ui/Ferrofluid";

type ThemeMode = "morning" | "afternoon" | "night";

interface AmbientOrb {
  color: string;
  opacity: number;
  size: string;
  x: string;
  y: string;
}

interface ThemeFerrofluidConfig {
  flavor: string;
  theme: ThemeMode;
  glass: boolean;
  lightMode: boolean;
  colors: string[];
  opacity: number;
  brightness: number;
  scale: number;
  spikeHeight: number;
  sharpness: number;
  tilt: number;
  turbulence: number;
  fluidity: number;
  speed: number;
  magnetism: number;
  mouseStrength: number;
  mouseRadius: number;
  mouseDampening: number;
  mixBlendMode?: React.CSSProperties["mixBlendMode"];
  orbs: AmbientOrb[];
}

function normalizeTheme(raw: string | null): ThemeMode {
  if (raw === "night") return "night";
  if (raw === "afternoon") return "afternoon";
  return "morning";
}

function getFlavorPalette(
  flavor: string,
  theme: ThemeMode,
  accentVar: string,
  brandAltVar: string,
): { colors: string[]; orbs: [string, string, string] } {
  if (flavor === "palo-alto") {
    if (theme === "night") {
      return {
        colors: ["#E6AEB2", "#B23E70", "#C8C15F"],
        orbs: ["#6B1F42", "#4A1426", "#A09C3E"],
      };
    }
    if (theme === "afternoon") {
      return {
        colors: ["#5C1A34", "#9E993C", "#D9A7A8"],
        orbs: ["#D9A7A8", "#A09C3E", "#EFE8D2"],
      };
    }
    return {
      colors: ["#6B1F42", "#C98E92", "#EFE8D2"],
      orbs: ["#D9A7A8", "#EFE8D2", "#A09C3E"],
    };
  }

  if (flavor === "fanger") {
    if (theme === "night") {
      return {
        colors: ["#FACC15", "#3B82F6", "#93C5FD"],
        orbs: ["#12367A", "#FACC15", "#1E3A8A"],
      };
    }
    if (theme === "afternoon") {
      return {
        colors: ["#12367A", "#CA9A04", "#CBD5E1"],
        orbs: ["#12367A", "#FACC15", "#E4E4E2"],
      };
    }
    return {
      colors: ["#1D4ED8", "#D4A008", "#E4E4E2"],
      orbs: ["#93C5FD", "#FDE047", "#E4E4E2"],
    };
  }

  if (flavor === "companion") {
    if (theme === "night") {
      return {
        colors: ["#60A5FA", "#B3C48A", "#F6C8E4"],
        orbs: ["#3B82F6", "#B3C48A", "#F6C8E4"],
      };
    }
    if (theme === "afternoon") {
      return {
        colors: ["#2563EB", "#8FA862", "#E8A9CE"],
        orbs: ["#93C5FD", "#B3C48A", "#F6C8E4"],
      };
    }
    return {
      colors: ["#3B82F6", "#B3C48A", "#F6C8E4"],
      orbs: ["#BFDBFE", "#D9E4C3", "#F6C8E4"],
    };
  }

  // Fallback dinámico para futuros flavors usando sus CSS custom properties
  if (theme === "night") {
    return {
      colors: [accentVar, brandAltVar, "#CBD5E1"],
      orbs: [accentVar, brandAltVar, "#334155"],
    };
  }
  return {
    colors: [brandAltVar, accentVar, "#E5E7EB"],
    orbs: [brandAltVar, accentVar, "#F5F1E8"],
  };
}

function readThemeConfig(): ThemeFerrofluidConfig {
  const fallbackAccent = "#9280ff";
  if (typeof document === "undefined") {
    return {
      flavor: "palo-alto",
      theme: "morning",
      glass: false,
      lightMode: true,
      colors: ["#6B1F42", "#C98E92", "#EFE8D2"],
      opacity: 0.24,
      brightness: 0.85,
      scale: 1.75,
      spikeHeight: 0.85,
      sharpness: 2.1,
      tilt: 45,
      turbulence: 0.9,
      fluidity: 0.48,
      speed: 0.34,
      magnetism: 0.88,
      mouseStrength: 0.9,
      mouseRadius: 0.22,
      mouseDampening: 0.14,
      orbs: [
        { color: "#D9A7A8", opacity: 0.14, size: "52vw", x: "14%", y: "18%" },
        { color: "#EFE8D2", opacity: 0.18, size: "48vw", x: "82%", y: "22%" },
        { color: "#A09C3E", opacity: 0.08, size: "44vw", x: "58%", y: "88%" },
      ],
    };
  }

  const root = document.documentElement;
  const theme = normalizeTheme(root.getAttribute("data-theme"));
  const flavor = root.getAttribute("data-flavor") ?? "palo-alto";
  const glass = root.getAttribute("data-glass-theme") === "on";
  const styles = getComputedStyle(root);
  const accent = styles.getPropertyValue("--ui-accent").trim() || fallbackAccent;
  const brandAlt = styles.getPropertyValue("--accent-brand-alt").trim() || accent;
  const isNight = theme === "night";
  const isAfternoon = theme === "afternoon";

  const { colors, orbs: orbColors } = getFlavorPalette(flavor, theme, accent, brandAlt);

  // En Liquid Glass, las tarjetas son translúcidas con blur/saturate:
  // necesitan más croma y luminosidad detrás para que el vidrio refracte vida.
  const orbBase = isNight ? (glass ? 0.22 : 0.12) : glass ? 0.26 : isAfternoon ? 0.14 : 0.11;
  const orbs: AmbientOrb[] = [
    { color: orbColors[0], opacity: orbBase, size: glass ? "58vw" : "50vw", x: "16%", y: "20%" },
    { color: orbColors[1], opacity: orbBase * 0.78, size: glass ? "52vw" : "46vw", x: "84%", y: "26%" },
    { color: orbColors[2], opacity: orbBase * 0.62, size: glass ? "50vw" : "42vw", x: "52%", y: "88%" },
  ];

  if (isNight) {
    return {
      flavor,
      theme,
      glass,
      lightMode: false,
      colors,
      opacity: glass ? 0.5 : 0.36,
      brightness: glass ? 1.2 : 1.05,
      scale: glass ? 1.68 : 1.82,
      spikeHeight: glass ? 0.96 : 0.88,
      sharpness: flavor === "fanger" ? 2.6 : 2.15,
      tilt: glass ? 46 : 43,
      turbulence: glass ? 1.05 : 0.92,
      fluidity: glass ? 0.58 : 0.48,
      speed: glass ? 0.38 : 0.34,
      magnetism: glass ? 0.95 : 0.88,
      mouseStrength: glass ? 1.15 : 0.95,
      mouseRadius: glass ? 0.24 : 0.22,
      mouseDampening: 0.13,
      mixBlendMode: "screen",
      orbs,
    };
  }

  return {
    flavor,
    theme,
    glass,
    lightMode: true,
    colors,
    opacity: glass ? (isAfternoon ? 0.34 : 0.3) : isAfternoon ? 0.24 : 0.2,
    brightness: glass ? 0.98 : 0.88,
    scale: glass ? 1.7 : 1.85,
    spikeHeight: glass ? 0.92 : 0.82,
    sharpness: flavor === "fanger" ? 2.35 : 2.0,
    tilt: glass ? 46 : 44,
    turbulence: glass ? 1.0 : 0.88,
    fluidity: glass ? 0.55 : 0.44,
    speed: glass ? 0.36 : 0.32,
    magnetism: glass ? 0.92 : 0.84,
    mouseStrength: glass ? 1.1 : 0.88,
    mouseRadius: glass ? 0.24 : 0.21,
    mouseDampening: 0.14,
    orbs,
  };
}

/**
 * Fondo interactivo adaptable a cada flavor, theme (morning / afternoon / night)
 * y versión Liquid Glass (`data-glass-theme="on"`).
 * Combina una atmósfera cromática con paralaje sutil al cursor + simulación
 * Ferrofluid WebGL en desktop.
 */
export function ThemeFerrofluidBackground({ paused = false }: { paused?: boolean }) {
  const [config, setConfig] = useState<ThemeFerrofluidConfig | null>(null);
  const [allowWebGl, setAllowWebGl] = useState(false);
  const [scrolling, setScrolling] = useState(false);
  const glowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sync = () => {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const isDesktop = window.matchMedia("(min-width: 1024px)").matches;
      setAllowWebGl(isDesktop && !reduced);
      setConfig(readThemeConfig());
    };
    const bootTimer = window.setTimeout(sync, 0);

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-flavor", "data-glass-theme", "style", "class"],
    });

    const desktopMql = window.matchMedia("(min-width: 1024px)");
    const motionMql = window.matchMedia("(prefers-reduced-motion: reduce)");
    desktopMql.addEventListener("change", sync);
    motionMql.addEventListener("change", sync);

    // Pausa el shader brevemente mientras se hace scroll para priorizar 120fps de UI
    let scrollTimer: number | null = null;
    const onScroll = () => {
      setScrolling(true);
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      scrollTimer = window.setTimeout(() => {
        scrollTimer = null;
        setScrolling(false);
      }, 140);
    };
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });

    // Paralaje muy sutil en los glows cromáticos siguiendo al puntero
    let pointerRaf = 0;
    let targetX = 0;
    let targetY = 0;
    const applyParallax = () => {
      pointerRaf = 0;
      const el = glowRef.current;
      if (!el) return;
      el.style.setProperty("--bg-px", `${targetX.toFixed(1)}px`);
      el.style.setProperty("--bg-py", `${targetY.toFixed(1)}px`);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const nx = e.clientX / Math.max(1, window.innerWidth) - 0.5;
      const ny = e.clientY / Math.max(1, window.innerHeight) - 0.5;
      targetX = nx * 42;
      targetY = ny * 34;
      if (!pointerRaf) pointerRaf = window.requestAnimationFrame(applyParallax);
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    return () => {
      window.clearTimeout(bootTimer);
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      if (pointerRaf) window.cancelAnimationFrame(pointerRaf);
      observer.disconnect();
      desktopMql.removeEventListener("change", sync);
      motionMql.removeEventListener("change", sync);
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  if (!config) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Capa atmosférica por flavor × theme × Liquid Glass con paralaje suave */}
      <div
        ref={glowRef}
        className="absolute inset-[-6%] transition-opacity duration-700 will-change-transform"
        style={
          {
            "--bg-px": "0px",
            "--bg-py": "0px",
            transform: "translate3d(var(--bg-px), var(--bg-py), 0)",
          } as React.CSSProperties
        }
      >
        {config.orbs.map((orb, idx) => (
          <div
            key={idx}
            className="absolute rounded-full transition-[background,opacity] duration-700"
            style={{
              width: orb.size,
              height: orb.size,
              left: orb.x,
              top: orb.y,
              opacity: orb.opacity,
              transform: "translate(-50%, -50%)",
              background: `radial-gradient(circle at center, ${orb.color} 0%, transparent 68%)`,
              filter: config.glass ? "blur(64px)" : "blur(82px)",
            }}
          />
        ))}
      </div>

      {/* Simulación WebGL Ferrofluid interactiva (desktop sin reduced-motion) */}
      {allowWebGl && (
        <div className="absolute inset-0 transition-opacity duration-500">
          <Ferrofluid
            colors={config.colors}
            lightMode={config.lightMode}
            transparent
            opacity={config.opacity}
            brightness={config.brightness}
            scale={config.scale}
            spikeHeight={config.spikeHeight}
            sharpness={config.sharpness}
            tilt={config.tilt}
            turbulence={config.turbulence}
            fluidity={config.fluidity}
            speed={config.speed}
            magnetism={config.magnetism}
            mouseInteraction
            mouseStrength={config.mouseStrength}
            mouseRadius={config.mouseRadius}
            mouseDampening={config.mouseDampening}
            clickPulse
            intro={false}
            dpr={config.glass ? 1.25 : 1}
            maxFps={36}
            mixBlendMode={config.mixBlendMode}
            paused={paused || scrolling}
          />
        </div>
      )}
    </div>
  );
}
