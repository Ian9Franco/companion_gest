"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { GitCommitHorizontal, History, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { AppSection } from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { ISLAND_OPEN_HISTORY_EVENT } from "@/lib/dynamicIsland/islandConstants";
import { trackButtonEdge } from "@/lib/trackButtonEdge";
import { FrostedOverlayBackdrop } from "@/components/ui/FrostedOverlayBackdrop";

function resolveSection(pathname: string): { id: AppSection; label: string } {
  if (pathname.startsWith("/planner")) return { id: "planner", label: "Planificador" };
  if (pathname.startsWith("/clients")) return { id: "clients", label: "Clientes" };
  if (pathname.startsWith("/tasks")) return { id: "tasks", label: "Tareas" };
  if (pathname.startsWith("/resources")) return { id: "resources", label: "Recursos" };
  if (pathname.startsWith("/team")) return { id: "team", label: "Equipo" };
  if (pathname.startsWith("/commissions")) return { id: "commissions", label: "Comisiones" };
  return { id: "general", label: "Dashboard" };
}

function getActionTone(action: string): "deleted" | "added" | "updated" {
  const normalized = action.toLowerCase();
  if (
    normalized.includes("elimin") ||
    normalized.includes("borr") ||
    normalized.includes("archiv") ||
    normalized.includes("descart") ||
    normalized.includes("quit")
  ) {
    return "deleted";
  }
  if (
    normalized.includes("cre") ||
    normalized.includes("agreg") ||
    normalized.includes("duplic") ||
    normalized.includes("subi") ||
    normalized.includes("registr") ||
    normalized.includes("uni") ||
    normalized.includes("reactiv") ||
    normalized.includes("complet")
  ) {
    return "added";
  }
  return "updated";
}

const TONE_STYLES = {
  deleted: {
    card: "bg-[#EF4444]/10 border-[#EF4444]/30",
    edge: "#EF4444",
    badge: "bg-[#EF4444]/15 text-[#EF4444]",
  },
  added: {
    card: "bg-[#22C55E]/10 border-[#22C55E]/30",
    edge: "#22C55E",
    badge: "bg-[#22C55E]/15 text-[#16A34A]",
  },
  updated: {
    card: "bg-[var(--bg-surface)] border-[var(--border-subtle)]",
    edge: "var(--accent-brand-alt, var(--accent-primary, #3B82F6))",
    badge:
      "bg-[color-mix(in_srgb,var(--accent-brand-alt,var(--accent-primary,#3B82F6))_15%,transparent)] text-[var(--accent-brand-alt,var(--accent-primary,#3B82F6))]",
  },
} as const;

/**
 * Panel lateral tipo historial Git filtrado POR SECCIÓN activa.
 * El overlay se porta a `document.body` para no quedar recortado por el
 * `transform` del topbar móvil (`.responsive-topbar`).
 */
export function ActivityHistoryDrawer({
  triggerClassName = "",
}: {
  triggerClassName?: string;
} = {}) {
  const pathname = usePathname();
  const { auditLog } = useAppStore();
  const [open, setOpen] = useState(false);
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [hasOpened, setHasOpened] = useState(false);

  const section = resolveSection(pathname);
  const sectionLogs = auditLog.filter((e) => e.section === section.id);

  useEffect(() => {
    const onOpenFromIsland = () => {
      setHasOpened(true);
      setOpen(true);
    };
    window.addEventListener(ISLAND_OPEN_HISTORY_EVENT, onOpenFromIsland);
    return () => {
      window.removeEventListener(ISLAND_OPEN_HISTORY_EVENT, onOpenFromIsland);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("[data-activity-history-drawer]")) return;
      queueMicrotask(() => setOpen(false));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const drawerPortal =
    mounted && typeof document !== "undefined" && hasOpened ? (
      createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              key="activity-history-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[80] flex h-dvh w-full justify-end"
              role="presentation"
            >
              <FrostedOverlayBackdrop
                ariaLabel="Cerrar historial"
                onClose={() => setOpen(false)}
              />
              <motion.aside
                data-activity-history-drawer
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={MOTION_SPRINGS.gentle}
                className="relative z-10 flex h-dvh w-full max-w-full flex-col border-l border-[#E6E2D8] bg-[var(--bg-canvas)] p-5 shadow-2xl sm:max-w-md pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] pl-[max(1.25rem,env(safe-area-inset-left))] pr-[max(1.25rem,env(safe-area-inset-right))]"
              >
                <div className="flex shrink-0 items-center justify-between border-b border-[#E6E2D8] pb-4">
                  <div className="flex items-center gap-2 min-w-0">
                    <GitCommitHorizontal className="w-4 h-4 shrink-0 text-[var(--ui-accent-ink)]" />
                    <h2 className="font-editorial truncate text-lg font-bold">
                      Historial · {section.label}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#E6E2D8] bg-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-4 space-y-3 [-webkit-overflow-scrolling:touch]">
                  {sectionLogs.length === 0 ? (
                    <p className="text-xs text-[#9A968E] text-center py-6">
                      Sin cambios registrados aún en {section.label}.
                    </p>
                  ) : (
                    sectionLogs.map((entry) => {
                      const tone = TONE_STYLES[getActionTone(entry.action)];
                      return (
                        <div
                          key={entry.id}
                          onPointerMove={trackButtonEdge}
                          style={{ "--ui-action-bg": tone.edge } as React.CSSProperties}
                          className={`ui-edge-light relative rounded-xl border px-3 py-2.5 space-y-1 transition-colors ${tone.card}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)] min-w-0">
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: tone.edge }}
                              />
                              <span className="truncate">{entry.actorName}</span>
                              <span
                                className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${tone.badge}`}
                              >
                                {entry.action}
                              </span>
                            </span>
                            <span className="shrink-0 text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                              {entry.timestamp}
                            </span>
                          </div>
                          <p className="text-xs font-bold text-[var(--text-primary)] break-words">
                            {entry.target}
                          </p>
                          {entry.detail && (
                            <p className="text-[11px] text-[var(--text-secondary)] break-words">
                              {entry.detail}
                            </p>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )
    ) : null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setHasOpened(true);
          setOpen(true);
        }}
        title={`Historial de cambios · ${section.label}`}
        className={`shrink-0 flex h-10 w-10 min-h-10 min-w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] cursor-pointer ${triggerClassName}`}
      >
        <History className="w-4 h-4" />
      </button>
      {drawerPortal}
    </>
  );
}