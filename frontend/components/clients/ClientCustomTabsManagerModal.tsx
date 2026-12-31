"use client";

import React, { useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown, ArrowUp, Plus, Settings2, Trash2, X } from "lucide-react";
import type { CustomDossierTab } from "@/lib/types";

interface ClientCustomTabsManagerModalProps {
  open: boolean;
  onClose: () => void;
  tabs: CustomDossierTab[];
  onSaveTabs: (nextTabs: CustomDossierTab[]) => void;
}

/**
 * Configuración REAL de solapas custom del cliente:
 * permite crear, renombrar, reordenar (subir/bajar) y eliminar solapas personalizadas.
 */
export function ClientCustomTabsManagerModal({
  open,
  onClose,
  tabs,
  onSaveTabs,
}: ClientCustomTabsManagerModalProps) {
  const [newTitle, setNewTitle] = useState("");
  const [draftTitles, setDraftTitles] = useState<Record<string, string>>({});

  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= tabs.length) return;
    const next = [...tabs];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved!);
    onSaveTabs(next);
  };

  const commitRename = (id: string, fallback: string) => {
    const raw = (draftTitles[id] ?? fallback).trim();
    if (!raw) return;
    onSaveTabs(tabs.map((t) => (t.id === id ? { ...t, title: raw } : t)));
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    const id = `custom_${Date.now().toString(36)}`;
    onSaveTabs([
      ...tabs,
      { id, title, content: "" },
    ]);
    setNewTitle("");
  };

  const handleDelete = (id: string) => {
    onSaveTabs(tabs.filter((t) => t.id !== id));
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[150] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.16 }}
            onClick={(e) => e.stopPropagation()}
            className="ui-modal-surface flex max-h-[82vh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-[var(--border-subtle)] shadow-2xl"
          >
            <header className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-[var(--text-primary)]">
                <Settings2 className="size-4 text-[var(--ui-accent-ink)]" />
                Configurar solapas
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar configuración de solapas"
                className="grid size-8 cursor-pointer place-items-center rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)]"
              >
                <X className="size-4" />
              </button>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              <form onSubmit={handleAdd} className="flex gap-2">
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Nueva solapa (ej. Briefing, Accesos)"
                  className="ai-prompt-surface flex-1 rounded-xl px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={!newTitle.trim()}
                  className="ui-action inline-flex h-9 cursor-pointer items-center gap-1 rounded-xl px-3 text-xs font-bold disabled:opacity-45"
                >
                  <Plus className="size-3.5" /> Crear
                </button>
              </form>

              {tabs.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--border-subtle)] py-6 text-center text-xs text-[var(--text-muted)]">
                  Todavía no hay solapas personalizadas en este cliente.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {tabs.map((tab, idx) => (
                    <li
                      key={tab.id}
                      className="flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-2"
                    >
                      <input
                        type="text"
                        value={draftTitles[tab.id] ?? tab.title}
                        onChange={(e) =>
                          setDraftTitles((prev) => ({ ...prev, [tab.id]: e.target.value }))
                        }
                        onBlur={() => commitRename(tab.id, tab.title)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.currentTarget.blur();
                          }
                        }}
                        aria-label={`Renombrar solapa ${tab.title}`}
                        className="min-w-0 flex-1 rounded-lg bg-transparent px-2 py-1 text-xs font-bold text-[var(--text-primary)] outline-none focus:bg-[var(--bg-surface)]"
                      />
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => move(idx, -1)}
                        aria-label="Subir solapa"
                        className="grid size-7 cursor-pointer place-items-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] disabled:opacity-30"
                      >
                        <ArrowUp className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === tabs.length - 1}
                        onClick={() => move(idx, 1)}
                        aria-label="Bajar solapa"
                        className="grid size-7 cursor-pointer place-items-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] disabled:opacity-30"
                      >
                        <ArrowDown className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(tab.id)}
                        aria-label={`Eliminar solapa ${tab.title}`}
                        className="grid size-7 cursor-pointer place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
