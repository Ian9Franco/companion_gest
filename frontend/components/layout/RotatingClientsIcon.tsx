"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Users } from "lucide-react";

function FacebookGlyph({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.236 2.686.236v2.971h-1.514c-1.491 0-1.956.93-1.956 1.886v2.267h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073Z" />
    </svg>
  );
}

function TiendanubeGlyph({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M17.5 19H7a4.5 4.5 0 0 1-.8-8.93A5.5 5.5 0 0 1 16.9 9a4 4 0 0 1 .6 10Z" />
      <path d="M9.5 14.5h5" />
    </svg>
  );
}

function InstagramGlyph({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

const ICONS = [
  { key: "users", Component: Users },
  { key: "facebook", Component: FacebookGlyph },
  { key: "tiendanube", Component: TiendanubeGlyph },
  { key: "instagram", Component: InstagramGlyph },
] as const;

/**
 * Ícono rotativo suave para "Clientes" en la sidebar.
 * Cicla entre Clientes, Facebook (Meta), Tiendanube e Instagram.
 * Arranca desfasado respecto a "Recursos" para que se sienta más orgánico.
 */
export function RotatingClientsIcon({ className = "size-4" }: { className?: string }) {
  const reducedMotion = useReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (reducedMotion) return;
    let intervalId: number | undefined;
    const timeoutId = window.setTimeout(() => {
      setIndex((prev) => (prev + 1) % ICONS.length);
      intervalId = window.setInterval(() => {
        setIndex((prev) => (prev + 1) % ICONS.length);
      }, 2800);
    }, 1400);

    return () => {
      window.clearTimeout(timeoutId);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, [reducedMotion]);

  if (reducedMotion) {
    return <Users className={className} />;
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
