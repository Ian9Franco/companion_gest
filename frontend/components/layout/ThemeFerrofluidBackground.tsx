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

  useEffect(() => {
    const sync = () => setConfig(readThemeConfig());
    const bootTimer = window.setTimeout(sync, 0);

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-flavor", "style", "class"],
    });

    return () => {
      window.clearTimeout(bootTimer);
      observer.disconnect();
    };
  }, []);

  if (!config) return null;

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
        intro
        paused={paused}
      />
    </div>
  );
}
