"use client";

import { useEffect } from "react";

/** Bloquea scroll del body solo en mobile mientras la isla está expandida. */
export function useIslandBodyScrollLock(active: boolean, mobile: boolean) {
  useEffect(() => {
    if (!active || !mobile || typeof document === "undefined") return;
    const prev = document.body.style.overflow;
    const prevPad = document.body.style.paddingRight;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`;
    return () => {
      document.body.style.overflow = prev;
      document.body.style.paddingRight = prevPad;
    };
  }, [active, mobile]);
}