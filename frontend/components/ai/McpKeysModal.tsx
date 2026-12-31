"use client";

import React from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { PlugZap, X } from "lucide-react";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import { McpAgentsHubPanel } from "./McpAgentsHubPanel";

interface McpKeysModalProps {
  open: boolean;
  onClose: () => void;
  flavorName: string;
  initialTab?: "tokens" | "channel" | "skills";
}

export function McpKeysModal({
  open,
  onClose,
  flavorName,
  initialTab = "tokens",
}: McpKeysModalProps) {
  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[160] flex items-center justify-center bg-black/45 p-4 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            transition={{ type: "spring", stiffness: 360, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="centro-ia-shell flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-[var(--border-subtle)]"
          >
            <header className="centro-ia-header flex items-center justify-between gap-3 px-5 py-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="ai-metal-border centro-ia-icon-glow flex size-9 shrink-0 items-center justify-center rounded-2xl text-[var(--ui-accent-ink)]">
                  <PlugZap className="relative z-10 size-4" />
                </div>
                <div className="min-w-0">
                  <h2 className="flex items-center gap-2 font-editorial text-base font-bold text-[var(--text-primary)]">
                    <span>Agentes & Skills · {flavorName}</span>
                  </h2>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Tokens MCP, canal entre agentes y skills personales o compartidas.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar panel de agentes MCP"
                {...edgeLightProps<HTMLButtonElement>()}
                className="ui-edge-light centro-ia-card grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="size-4" />
              </button>
            </header>

            <McpAgentsHubPanel flavorName={flavorName} initialTab={initialTab} />
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
