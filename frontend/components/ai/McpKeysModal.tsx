"use client";

import React from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { PlugZap, X } from "lucide-react";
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
          className="fixed inset-0 z-[160] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18 }}
            onClick={(e) => e.stopPropagation()}
            className="ui-modal-surface flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-[var(--border-subtle)] shadow-2xl"
          >
            <header className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 text-sm font-extrabold text-[var(--text-primary)]">
                  <PlugZap className="size-4 text-[var(--ui-accent-ink)]" />
                  <span>Agentes & MCP · {flavorName}</span>
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Tokens, Canal Agentes y Skills personales o compartidas del equipo.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar panel de agentes MCP"
                className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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
