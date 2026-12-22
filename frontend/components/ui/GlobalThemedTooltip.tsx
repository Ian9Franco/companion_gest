"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

type TipState = {
  text: string;
  x: number;
  y: number;
  placeAbove: boolean;
  align: "left" | "center" | "right";
};

const SHOW_DELAY_MS = 280;

/**
 * Tooltip global estilizado y adaptado al theme activo (Morning / Afternoon / Night y flavors).
 * Intercepta atributos `title` nativos al hacer hover (sin cambiar cada botón uno por uno),
 * ocultando el tooltip gris del navegador y restaurando el `title` al salir.
 */
export function GlobalThemedTooltip() {
  const reducedMotion = Boolean(useReducedMotion());
  const [tip, setTip] = useState<TipState | null>(null);
  const timerRef = useRef<number | null>(null);
  const activeElRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const restoreActiveTitle = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      const el = activeElRef.current;
      if (el) {
        const saved = el.getAttribute("data-ctip");
        if (saved && !el.hasAttribute("title")) {
          el.setAttribute("title", saved);
        }
        el.removeAttribute("data-ctip");
        activeElRef.current = null;
      }
    };

    const showFor = (el: HTMLElement) => {
      const text = el.getAttribute("title") || el.getAttribute("data-ctip");
      if (!text || !text.trim()) return;
      if (activeElRef.current && activeElRef.current !== el) {
        restoreActiveTitle();
      }
      if (!el.hasAttribute("data-ctip")) {
        el.setAttribute("data-ctip", text);
        el.removeAttribute("title");
      }
      activeElRef.current = el;

      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        if (!el.isConnected) {
          restoreActiveTitle();
          return;
        }
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return;
        const vw = window.innerWidth;
        const placeAbove = rect.bottom + 48 > window.innerHeight && rect.top > 48;
        const cx = rect.left + rect.width / 2;
        const align: TipState["align"] =
          cx > vw - 148 ? "right" : cx < 148 ? "left" : "center";
        const x =
          align === "right"
            ? Math.max(12, vw - rect.right)
            : align === "left"
              ? Math.max(12, rect.left)
              : Math.min(vw - 16, Math.max(16, cx));
        setTip({
          text: text.trim(),
          x,
          y: placeAbove ? rect.top - 8 : rect.bottom + 8,
          placeAbove,
          align,
        });
      }, SHOW_DELAY_MS);
    };

    const onPointerOver = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const target = e.target as HTMLElement | null;
      const withTip = target?.closest?.("[title], [data-ctip]") as HTMLElement | null;
      if (!withTip) return;
      if (withTip === activeElRef.current) return;
      showFor(withTip);
    };

    const onPointerOut = (e: PointerEvent) => {
      const el = activeElRef.current;
      if (!el) return;
      const related = e.relatedTarget as Node | null;
      if (related && el.contains(related)) return;
      restoreActiveTitle();
      setTip(null);
    };

    const onDismiss = () => {
      restoreActiveTitle();
      setTip(null);
    };

    document.addEventListener("pointerover", onPointerOver, true);
    document.addEventListener("pointerout", onPointerOut, true);
    document.addEventListener("pointerdown", onDismiss, true);
    window.addEventListener("scroll", onDismiss, true);
    window.addEventListener("blur", onDismiss);

    return () => {
      restoreActiveTitle();
      document.removeEventListener("pointerover", onPointerOver, true);
      document.removeEventListener("pointerout", onPointerOut, true);
      document.removeEventListener("pointerdown", onDismiss, true);
      window.removeEventListener("scroll", onDismiss, true);
      window.removeEventListener("blur", onDismiss);
    };
  }, []);

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {tip && (
        <motion.div
          role="tooltip"
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: tip.placeAbove ? 4 : -4, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: tip.placeAbove ? 3 : -3, scale: 0.97 }}
          transition={{ duration: 0.14, ease: "easeOut" }}
          style={{
            position: "fixed",
            ...(tip.align === "right" ? { right: tip.x } : { left: tip.x }),
            top: tip.y,
            transform:
              tip.align === "center"
                ? tip.placeAbove
                  ? "translate(-50%, -100%)"
                  : "translate(-50%, 0)"
                : tip.placeAbove
                  ? "translate(0, -100%)"
                  : "translate(0, 0)",
            zIndex: 9999,
          }}
          className="pointer-events-none w-max max-w-[260px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11px] font-semibold leading-snug text-[var(--text-primary)] shadow-[0_12px_30px_-8px_rgba(0,0,0,0.45)] backdrop-blur-md"
        >
          {tip.text}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
