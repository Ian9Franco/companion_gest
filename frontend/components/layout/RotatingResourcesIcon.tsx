"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Cloud, FolderOpen } from "lucide-react";
import { PinterestLogo } from "@/components/ui/PinterestLogo";

function YouTubeGlyph({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M23.5 6.2a3.02 3.02 0 0 0-2.12-2.14C19.52 3.55 12 3.55 12 3.55s-7.52 0-9.38.51A3.02 3.02 0 0 0 .5 6.2 31.6 31.6 0 0 0 0 12a31.6 31.6 0 0 0 .5 5.8 3.02 3.02 0 0 0 2.12 2.14c1.86.51 9.38.51 9.38.51s7.52 0 9.38-.51a3.02 3.02 0 0 0 2.12-2.14A31.6 31.6 0 0 0 24 12a31.6 31.6 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.25 3.6-6.25 3.6Z" />
    </svg>
  );
}

const ICONS = [
  { key: "folder", Component: FolderOpen },
  { key: "pinterest", Component: PinterestLogo },
  { key: "youtube", Component: YouTubeGlyph },
  { key: "drive", Component: Cloud },
] as const;

/**
 * Ícono rotativo suave para "Recursos" en la sidebar.
 * Cicla entre carpeta, Pinterest, YouTube y Drive respetando `prefers-reduced-motion`.
 */
export function RotatingResourcesIcon({ className = "size-4" }: { className?: string }) {
  const reducedMotion = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reducedMotion) return;
    const id = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % ICONS.length);
    }, 2800);
    return () => window.clearInterval(id);
  }, [reducedMotion]);

  if (reducedMotion) {
    return <FolderOpen className={className} />;
  }

  const current = ICONS[index] ?? ICONS[0];
  const Icon = current.Component;

  return (
    <span className={`relative inline-grid place-items-center ${className}`}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={current.key}
          initial={{ opacity: 0, scale: 0.72, rotate: -14 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          exit={{ opacity: 0, scale: 0.72, rotate: 14 }}
          transition={{ duration: 0.32, ease: "easeOut" }}
          className="inline-grid place-items-center"
        >
          <Icon className={className} />
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
