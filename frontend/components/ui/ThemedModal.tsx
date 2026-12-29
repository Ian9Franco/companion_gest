"use client";

import React, { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { MOTION_EASING, MOTION_SPRINGS } from "@/lib/motion/presets";
import { FrostedOverlayBackdrop } from "@/components/ui/FrostedOverlayBackdrop";
import { edgeLightProps } from "@/components/ui/EdgeLight";

export interface ThemedModalProps {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  headerBadge?: React.ReactNode;
  footer?: React.ReactNode;
  maxWidthClassName?: string;
  zIndexClassName?: string;
  bodyClassName?: string;
  children: React.ReactNode;
}

/**
 * Modal editorial reutilizable compatible con Mañana, Tarde, Noche,
 * todos los flavors y Liquid Glass (`data-glass-theme="on"`).
 */
export function ThemedModal({
  open,
  onClose,
  ariaLabel,
  title,
  subtitle,
  icon,
  headerBadge,
  footer,
  maxWidthClassName = "max-w-2xl",
  zIndexClassName = "z-50",
  bodyClassName = "overflow-y-auto px-5 py-4 sm:px-6",
  children,
}: ThemedModalProps) {
  const reducedMotion = useReducedMotion();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="themed-modal-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{
            duration: reducedMotion ? 0 : 0.2,
            ease: MOTION_EASING.editorial,
          }}
          className={`fixed inset-0 ${zIndexClassName} flex items-center justify-center p-3 sm:p-4`}
          role="presentation"
        >
          <FrostedOverlayBackdrop ariaLabel="Cerrar modal" onClose={onClose} />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={ariaLabel}
            initial={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 12, scale: 0.97 }
            }
            animate={
              reducedMotion
                ? { opacity: 1 }
                : { opacity: 1, y: 0, scale: 1 }
            }
            exit={
              reducedMotion
                ? { opacity: 0, transition: { duration: 0.12 } }
                : {
                    opacity: 0,
                    y: 8,
                    scale: 0.975,
                    transition: { duration: 0.16, ease: MOTION_EASING.editorial },
                  }
            }
            transition={reducedMotion ? { duration: 0 } : MOTION_SPRINGS.snappy}
            onClick={(e) => e.stopPropagation()}
            className={`ui-modal-surface relative z-10 flex w-full ${maxWidthClassName} max-h-[90vh] flex-col overflow-hidden rounded-[26px] will-change-[transform,opacity]`}
          >
            {/* Header */}
            <header className="ui-modal-header flex items-start justify-between gap-3 px-5 pt-5 pb-4 sm:px-6 shrink-0">
              <div className="flex items-start gap-3 min-w-0">
                {icon && (
                  <div className="ui-modal-icon-badge mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-2xl">
                    {icon}
                  </div>
                )}
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-editorial text-lg sm:text-xl font-bold text-[var(--text-primary)] leading-tight truncate">
                      {title}
                    </h2>
                    {headerBadge}
                  </div>
                  {subtitle && (
                    <p className="text-xs text-[var(--text-muted)] leading-snug">
                      {subtitle}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar"
                {...edgeLightProps<HTMLButtonElement>()}
                className="ui-edge-light ui-row-control shrink-0 rounded-full border border-transparent p-1.5 text-[var(--text-muted)] hover:border-[var(--border-subtle)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            {/* Body */}
            <div className={`flex-1 min-h-0 ${bodyClassName}`}>
              {children}
            </div>

            {/* Footer opcional */}
            {footer && (
              <footer className="ui-modal-footer px-5 py-3.5 sm:px-6 shrink-0">
                {footer}
              </footer>
            )}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
