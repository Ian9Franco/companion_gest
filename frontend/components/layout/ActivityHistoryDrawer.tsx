"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { GitCommitHorizontal, History, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { AppSection } from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";

function resolveSection(pathname: string): { id: AppSection; label: string } {
  if (pathname.startsWith("/planner")) return { id: "planner", label: "Planificador" };
  if (pathname.startsWith("/clients")) return { id: "clients", label: "Clientes" };
  if (pathname.startsWith("/tasks")) return { id: "tasks", label: "Tareas" };
  if (pathname.startsWith("/resources")) return { id: "resources", label: "Recursos" };
  if (pathname.startsWith("/team")) return { id: "team", label: "Equipo" };
  if (pathname.startsWith("/commissions")) return { id: "commissions", label: "Comisiones" };
  return { id: "general", label: "Dashboard" };
}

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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={`Historial de cambios · ${section.label}`}
        className="min-w-10 min-h-10 w-10 h-10 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
      >
        <History className="w-4 h-4" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[1px] flex justify-end"
            onClick={() => setOpen(false)}
          >
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={MOTION_SPRINGS.gentle}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm h-full bg-[var(--bg-canvas)] border-l border-[#E6E2D8] p-5 shadow-2xl flex flex-col"
            >
              <div className="flex items-center justify-between pb-4 border-b border-[#E6E2D8]">
                <div className="flex items-center gap-2">
                  <GitCommitHorizontal className="w-4 h-4 text-[#EC4899]" />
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
                  sectionLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className="relative pl-5 border-l-2 border-[#E6E2D8] space-y-0.5"
                    >
                      <span className="absolute -left-[5px] top-1.5 w-2 h-2 rounded-full bg-[#141413]" />
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">
                          {entry.actorName}{" "}
                          <span className="font-medium text-[#5C5A55]">
                            {entry.action}
                          </span>
                        </span>
                        <span className="text-[10px] font-mono text-[#9A968E] tabular-nums">
                          {entry.timestamp}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[#141413]">
                        {entry.target}
                      </p>
                      <p className="text-[11px] text-[#5C5A55]">
                        {entry.detail}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
