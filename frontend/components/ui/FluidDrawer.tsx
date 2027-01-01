"use client";

import React, { useEffect, useId, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  MOTION_EASING,
  useSurfaceMotion,
} from "@/lib/motion/presets";
import {
  parseDrawerWidthPx,
  registerPushDrawer,
  unregisterPushDrawer,
} from "@/lib/motion/drawerPush";
import { FrostedOverlayBackdrop } from "@/components/ui/FrostedOverlayBackdrop";

export type FluidDrawerProps = {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  closeAriaLabel?: string;
  /** Clase de ancho máximo en desktop/tablet (ej. `sm:max-w-[30rem]`). */
  maxWidthClassName?: string;
  /** Clases extra del panel `<motion.aside>`. */
  panelClassName?: string;
  /** Clase de z-index del overlay. */
  zIndexClassName?: string;
  /** Si false, el drawer no bloquea ni oscurece el resto de la app (modo flotante). */
  modal?: boolean;
  /** Si true (default en desktop), empuja/colapsa el contenido detrás mientras flota encima. */
  pushLayout?: boolean;
  /** Atributo data opcional para detectores de click fuera. */
  dataAttributes?: Record<string, string | boolean | undefined>;
  children: React.ReactNode;
};

/**
 * Panel lateral reutilizable con la misma física fluida (`FLUID_SHELL_SPRING`)
 * que la Dynamic Island y la Sidebar. Pensado para Nueva tarea, Historial,
 * Notificaciones, Drive y futuros drawers laterales.
 */
export function FluidDrawer({
  open,
  onClose,
  ariaLabel,
  closeAriaLabel = "Cerrar panel",
  maxWidthClassName = "sm:max-w-[30rem]",
  panelClassName = "",
  zIndexClassName = "z-[80]",
  modal = true,
  pushLayout = true,
  dataAttributes,
  children,
}: FluidDrawerProps) {
  const drawerId = useId();
  const surfaceMotion = useSurfaceMotion();
  const reducedMotion = surfaceMotion.isReduced;
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const shellTransition = surfaceMotion.panel;
  const enterState = reducedMotion
    ? { opacity: 0 }
    : surfaceMotion.isLiquid
      ? { x: "104%", opacity: 0.88, scale: 0.98 }
      : { x: "106%", opacity: 0.92, scaleX: 1.03, scaleY: 0.985 };
  const openState = reducedMotion
    ? { opacity: 1 }
    : { x: 0, opacity: 1, scale: 1, scaleX: 1, scaleY: 1 };
  const exitState = reducedMotion
    ? { opacity: 0, transition: { duration: 0.12 } }
    : surfaceMotion.isLiquid
      ? {
          x: "104%",
          opacity: 0.82,
          scale: 0.98,
          transition: surfaceMotion.panel,
        }
      : {
          x: "106%",
          opacity: 0.88,
          scaleX: 1.03,
          scaleY: 0.985,
          transition: surfaceMotion.panel,
        };

  useEffect(() => {
    if (!open || !pushLayout) {
      unregisterPushDrawer(drawerId);
      return;
    }
    registerPushDrawer(drawerId, parseDrawerWidthPx(maxWidthClassName));
    return () => {
      unregisterPushDrawer(drawerId);
    };
  }, [open, pushLayout, drawerId, maxWidthClassName]);

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="fluid-drawer-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{
            duration: reducedMotion ? 0 : 0.24,
            ease: MOTION_EASING.editorial,
          }}
          className={`fixed inset-0 ${zIndexClassName} flex h-dvh w-full justify-end sm:p-3 ${
            modal ? "" : "pointer-events-none"
          }`}
          role="presentation"
        >
          {modal ? (
            <FrostedOverlayBackdrop ariaLabel={closeAriaLabel} onClose={onClose} />
          ) : null}
          <motion.aside
            role="dialog"
            aria-modal={modal ? "true" : undefined}
            aria-label={ariaLabel}
            initial={enterState}
            animate={openState}
            exit={exitState}
            transition={shellTransition}
            onClick={(e) => e.stopPropagation()}
            {...dataAttributes}
            className={`pointer-events-auto relative z-10 flex h-full w-full max-w-full flex-col overflow-hidden border border-[#E6E2D8] bg-[var(--bg-canvas)] shadow-[0_18px_48px_-12px_rgba(0,0,0,0.28)] will-change-[transform,opacity] pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:rounded-[24px] sm:p-5 ${maxWidthClassName} ${panelClassName}`}
          >
            {children}
          </motion.aside>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
