"use client";

import React, { useEffect, useState } from "react";
import { ReflectiveCard } from "@/components/ui/ReflectiveCard";

interface PhoneFrameProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Marco de celular con acabado metálico reflectante (`ReflectiveCard`).
 * Adapta automáticamente `theme` (claro/oscuro) y entra completo en el alto
 * de la pantalla sin generar scroll.
 */
export function PhoneFrame({ children, className = "" }: PhoneFrameProps) {
  const [rcTheme, setRcTheme] = useState<"dark" | "light">("light");

  useEffect(() => {
    const sync = () => {
      const theme = document.documentElement.getAttribute("data-theme");
      setRcTheme(theme === "night" ? "dark" : "light");
    };
    sync();

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, []);

  return (
    <div
      className={`relative mx-auto w-full max-w-[330px] h-[min(640px,calc(100dvh-7.5rem))] max-h-[calc(100dvh-7.5rem)] ${className}`}
    >
      <ReflectiveCard
        theme={rcTheme}
        width="100%"
        height="100%"
        radius={34}
        padding={10}
        metalness={0.9}
        roughness={0.28}
        blurStrength={6}
        shine={0.95}
        glare={0.45}
        tiltStrength={8}
        touchTilt={false}
        intro
      >
        {/* Parlante / cámara */}
        <div className="shrink-0 flex items-center justify-center pb-2 pt-0.5" aria-hidden="true">
          <div className="flex items-center gap-1.5 rounded-full bg-black/15 dark:bg-white/10 border border-black/10 dark:border-white/15 px-3 py-1">
            <span className="size-1.5 rounded-full bg-current opacity-40" />
            <span className="h-1 w-9 rounded-full bg-current opacity-40" />
          </div>
        </div>

        {/* Pantalla */}
        <div className="relative flex-1 min-h-0 w-full overflow-hidden rounded-[24px] bg-[var(--bg-canvas)] border border-black/10 dark:border-white/10">
          {children}
        </div>

        {/* Indicador inferior */}
        <div className="shrink-0 flex items-center justify-center pt-2 pb-0.5" aria-hidden="true">
          <span className="h-1 w-20 rounded-full bg-current opacity-35" />
        </div>
      </ReflectiveCard>
    </div>
  );
}
