"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { GitCommitHorizontal, History, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { AppSection } from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { trackButtonEdge } from "@/lib/trackButtonEdge";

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
 */
export function ActivityHistoryDrawer() {
  const pathname = usePathname();
  const { auditLog } = useAppStore();
  const [open, setOpen] = useState(false);

  const section = resolveSection(pathname);
  const sectionLogs = auditLog.filter((e) => e.section === section.id);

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

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={`Historial de cambios · ${section.label}`}
        className="shrink-0 min-w-10 min-h-10 w-10 h-10 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
      >
        <History className="w-4 h-4" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex justify-end pointer-events-none"
          >
            <div
              className="absolute inset-0 bg-black/30 backdrop-blur-[1px] pointer-events-none"
              aria-hidden
            />
            <motion.aside
              data-activity-history-drawer
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={MOTION_SPRINGS.gentle}
              className="relative z-10 pointer-events-auto w-full max-w-sm h-full bg-[var(--bg-canvas)] border-l border-[#E6E2D8] p-5 shadow-2xl flex flex-col"
            >
              <div className="flex items-center justify-between pb-4 border-b border-[#E6E2D8]">
                <div className="flex items-center gap-2">
                  <GitCommitHorizontal className="w-4 h-4 text-[var(--ui-accent-ink)]" />
                  <h2 className="font-editorial text-lg font-bold">
                    Historial · {section.label}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="w-8 h-8 rounded-xl bg-white border border-[#E6E2D8] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto py-4 space-y-3">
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
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: tone.edge }} />
                            <span className="truncate">{entry.actorName}</span>
                            <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold shrink-0 ${tone.badge}`}>
                              {entry.action}
                            </span>
                          </span>
                          <span className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums shrink-0">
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
      </AnimatePresence>
    </>
  );
}
