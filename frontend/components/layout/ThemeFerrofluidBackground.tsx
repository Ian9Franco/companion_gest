"use client";

import React, { useEffect, useState } from "react";
import { Ferrofluid } from "@/components/ui/Ferrofluid";

interface ThemeFerrofluidConfig {
  lightMode: boolean;
  colors: string[];
  opacity: number;
  brightness: number;
}

function readThemeConfig(): ThemeFerrofluidConfig {
  if (typeof document === "undefined") {
    return {
      lightMode: true,
      colors: ["#d8d0c2", "#b8aa96", "#ede7dc"],
      opacity: 0.22,
      brightness: 0.85,
    };
  }

  const root = document.documentElement;
  const theme = root.getAttribute("data-theme") ?? "day";
  const styles = getComputedStyle(root);
  const accent = styles.getPropertyValue("--ui-accent").trim() || "#9280ff";
  const brandAlt = styles.getPropertyValue("--accent-brand-alt").trim() || accent;
  const isNight = theme === "night";

  if (isNight) {
    return {
      lightMode: false,
      colors: [accent, brandAlt, "#9ca3af"],
      opacity: 0.24,
      brightness: 0.72,
    };
  }

  return {
    lightMode: true,
    colors: [brandAlt, accent, "#f5f1e8"],
    opacity: 0.22,
    brightness: 0.82,
  };
}

/**
 * Fondo Ferrofluid sutil y adaptable a cada theme.
 * Siempre detrás de todo (`fixed inset-0 z-0 pointer-events-none`), sin tapar
 * ningún contenedor ni información.
 */
export function ThemeFerrofluidBackground({ paused = false }: { paused?: boolean }) {
  const [config, setConfig] = useState<ThemeFerrofluidConfig | null>(null);
  const [allowWebGl, setAllowWebGl] = useState(false);
  const [scrolling, setScrolling] = useState(false);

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
      attributeFilter: ["data-theme", "data-flavor", "style", "class"],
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

    return () => {
      window.clearTimeout(bootTimer);
      if (scrollTimer !== null) window.clearTimeout(scrollTimer);
      observer.disconnect();
      desktopMql.removeEventListener("change", sync);
      motionMql.removeEventListener("change", sync);
      window.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, []);

  if (!config || !allowWebGl) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <Ferrofluid
        colors={config.colors}
        lightMode={config.lightMode}
        transparent
        opacity={config.opacity}
        brightness={config.brightness}
        scale={1.8}
        spikeHeight={0.85}
        sharpness={2.1}
        tilt={44}
        turbulence={0.9}
        fluidity={0.42}
        speed={0.32}
        magnetism={0.85}
        mouseInteraction
        mouseStrength={0.65}
        mouseRadius={0.2}
        clickPulse
        intro={false}
        dpr={1}
        maxFps={30}
        paused={paused || scrolling}
      />
    </div>
  );
}
