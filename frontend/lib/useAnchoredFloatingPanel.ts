"use client";

import {
  useCallback,
  useEffect,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";

type UseAnchoredFloatingPanelOptions = {
  open: boolean;
  anchorRef: RefObject<HTMLElement | null>;
  /** Ancho del panel en px (`w-72` = 288). */
  width?: number;
  gap?: number;
  zIndex?: number;
};

/** Posiciona un panel `position: fixed` alineado al ancla (evita recortes por overflow del scroll). */
export function useAnchoredFloatingPanel({
  open,
  anchorRef,
  width = 288,
  gap = 6,
  zIndex = 200,
}: UseAnchoredFloatingPanelOptions) {
  const [style, setStyle] = useState<CSSProperties>({ visibility: "hidden" });

  const sync = useCallback(() => {
    const rect = anchorRef.current?.getBoundingClientRect();
    if (!rect) return;
    const maxWidth = Math.min(width, window.innerWidth - 24);
    const left = Math.min(Math.max(12, rect.left), window.innerWidth - maxWidth - 12);
    setStyle({
      position: "fixed",
      top: rect.bottom + gap,
      left,
      width: maxWidth,
      zIndex,
      visibility: "visible",
    });
  }, [anchorRef, gap, width, zIndex]);

  useEffect(() => {
    if (!open) return;
    sync();
    const onLayout = () => sync();
    window.addEventListener("resize", onLayout);
    window.addEventListener("scroll", onLayout, true);
    return () => {
      window.removeEventListener("resize", onLayout);
      window.removeEventListener("scroll", onLayout, true);
    };
  }, [open, sync]);

  return { style, sync };
}