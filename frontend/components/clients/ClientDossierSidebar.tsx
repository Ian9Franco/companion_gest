"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  GitCommitHorizontal,
  Pin,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import { ClientDossierHistoryEntry } from "@/lib/types";
import { getSupabaseClient } from "@/lib/supabase/client";
import { fetchClientDossierHistory } from "@/lib/supabase/roadmapSync";
import { computeLineDiff } from "./DossierTextEditor";

interface GitDiffRow {
  kind: "hunk" | "context" | "added" | "removed";
  oldLine?: number;
  newLine?: number;
  text: string;
}

interface GitDiffSummary {
  rows: GitDiffRow[];
  additions: number;
  deletions: number;
}

/**
 * Construye un diff unificado estilo Git (hunks @@ -a,b +c,d @@ con contexto de 2 líneas
 * y numeración de línea vieja/nueva) a partir de dos snapshots de texto.
 */
function buildGitUnifiedDiff(beforeText: string, afterText: string): GitDiffSummary {
  const raw = computeLineDiff(beforeText || "", afterText || "");

  // Anotar números de línea reales antes y después
  let oldNum = 1;
  let newNum = 1;
  const numbered = raw.map((line) => {
    if (line.kind === "same") {
      const item = { kind: "context" as const, oldLine: oldNum, newLine: newNum, text: line.text };
      oldNum += 1;
      newNum += 1;
      return item;
    }
    if (line.kind === "removed") {
      const item = { kind: "removed" as const, oldLine: oldNum, newLine: undefined, text: line.text };
      oldNum += 1;
      return item;
    }
    const item = { kind: "added" as const, oldLine: undefined, newLine: newNum, text: line.text };
    newNum += 1;
    return item;
  });

  const additions = numbered.filter((r) => r.kind === "added").length;
  const deletions = numbered.filter((r) => r.kind === "removed").length;

  if (additions === 0 && deletions === 0) {
    return { rows: [], additions: 0, deletions: 0 };
  }

  // Marcar qué líneas se incluyen (cambios + 2 líneas de contexto alrededor)
  const CONTEXT = 2;
  const keep = new Array<boolean>(numbered.length).fill(false);
  for (let i = 0; i < numbered.length; i += 1) {
    if (numbered[i].kind !== "context") {
      const start = Math.max(0, i - CONTEXT);
      const end = Math.min(numbered.length - 1, i + CONTEXT);
      for (let k = start; k <= end; k += 1) keep[k] = true;
    }
  }

  // Agrupar bloques contiguos en hunks estilo `@@ -oldStart,oldCount +newStart,newCount @@`
  const rows: GitDiffRow[] = [];
  let idx = 0;
  while (idx < numbered.length) {
    if (!keep[idx]) {
      idx += 1;
      continue;
    }
    const hunkStart = idx;
    while (idx < numbered.length && keep[idx]) idx += 1;
    const slice = numbered.slice(hunkStart, idx);

    const firstOld = slice.find((s) => s.oldLine !== undefined)?.oldLine ?? 1;
    const firstNew = slice.find((s) => s.newLine !== undefined)?.newLine ?? 1;
    const oldCount = slice.filter((s) => s.oldLine !== undefined).length;
    const newCount = slice.filter((s) => s.newLine !== undefined).length;

    rows.push({
      kind: "hunk",
      text: `@@ -${firstOld},${oldCount} +${firstNew},${newCount} @@`,
    });
    for (const line of slice) {
      rows.push(line);
    }
  }

  return { rows: rows.slice(0, 80), additions, deletions };
}

function formatCompactDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface ClientDossierSidebarProps {
  clientId: string;
  activeTabId: string;
  activeTabLabel: string;
  /** Incrementar cuando se guarda texto para recargar el historial de diffs */
  historyVersion: number;
}

/**
 * Panel lateral derecho de la Ficha 360°:
 * - Notas rápidas fijables (por solapa o globales del cliente)
 * - Historial de cambios con diff unificado estilo Git (hunks, números de línea y +/-)
 */
export function ClientDossierSidebar({
  clientId,
  activeTabId,
  activeTabLabel,
  historyVersion,
}: ClientDossierSidebarProps) {
  const { clientNotes, addDirectClientNote, toggleClientNotePinned, removeClientNote } =
    useAppStore();

  const [history, setHistory] = useState<ClientDossierHistoryEntry[]>([]);
  const [noteFilter, setNoteFilter] = useState<"tab" | "all">("tab");
  const [historyFilter, setHistoryFilter] = useState<"all" | "tab">("all");
  const [addingNote, setAddingNote] = useState(false);
  const [noteBody, setNoteBody] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let cancelled = false;
    void fetchClientDossierHistory(supabase, clientId).then((rows) => {
      if (!cancelled) {
        setHistory(rows);
        if (rows[0]) {
          setExpandedIds((prev) =>
            Object.keys(prev).length === 0 ? { [rows[0].id]: true } : prev
          );
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [clientId, historyVersion]);

  const notesForClient = useMemo(
    () =>
      clientNotes
        .filter((n) => n.clientId === clientId)
        .filter((n) =>
          noteFilter === "all"
            ? true
            : n.sectionKey === activeTabId ||
              n.sectionKey === activeTabLabel ||
              !n.sectionKey ||
              n.sectionKey === "general"
        )
        .sort((a, b) => Number(b.pinned) - Number(a.pinned)),
    [clientNotes, clientId, noteFilter, activeTabId, activeTabLabel]
  );

  const visibleHistory = useMemo(() => {
    if (historyFilter === "all") return history;
    const target = activeTabLabel.toLowerCase();
    const isSummaryTab =
      activeTabId === "summary" || target.includes("resumen") || target.includes("protocolo");
    return history.filter((h) => {
      const label = h.sectionLabel.toLowerCase();
      if (label.includes(target) || target.includes(label)) return true;
      if (isSummaryTab && label.startsWith("resumen ·")) return true;
      return false;
    });
  }, [history, historyFilter, activeTabLabel, activeTabId]);

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteBody.trim()) return;
    setSavingNote(true);
    const ok = await addDirectClientNote(clientId, noteBody.trim(), activeTabId, true);
    setSavingNote(false);
    if (ok) {
      setNoteBody("");
      setAddingNote(false);
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <aside className="space-y-4">
      {/* Bloque 1: Notas rápidas */}
      <section className="rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Pin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)] truncate">
              Notas
            </h2>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[var(--bg-canvas)] text-[var(--text-muted)]">
              {notesForClient.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setNoteFilter((v) => (v === "tab" ? "all" : "tab"))}
              className="rounded-lg px-2 py-1 text-[10px] font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)] cursor-pointer transition-colors"
              title="Alternar entre notas de esta solapa o todas"
            >
              {noteFilter === "tab" ? "Solapa" : "Todas"}
            </button>
            <button
              type="button"
              onClick={() => setAddingNote((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] cursor-pointer transition-colors"
            >
              {addingNote ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
              <span>{addingNote ? "Cerrar" : "Agregar"}</span>
            </button>
          </div>
        </div>

        {addingNote && (
          <form onSubmit={handleAddNote} className="space-y-2">
            <textarea
              rows={2}
              autoFocus
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              placeholder={`Nota rápida para "${activeTabLabel}"...`}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)] resize-none"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingNote || !noteBody.trim()}
                className="rounded-lg bg-[var(--accent-primary)] text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-40"
              >
                {savingNote ? "Guardando..." : "Fijar nota"}
              </button>
            </div>
          </form>
        )}

        {notesForClient.length === 0 ? (
          <p className="text-[11px] text-[var(--text-muted)] py-1">
            Sin notas fijadas para esta vista.
          </p>
        ) : (
          <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
            {notesForClient.map((note) => (
              <div
                key={note.id}
                className={`group rounded-xl border px-3 py-2.5 space-y-1 transition-colors ${
                  note.pinned
                    ? "bg-amber-500/10 border-amber-500/30"
                    : "bg-[var(--bg-canvas)] border-[var(--border-subtle)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-bold text-[var(--text-secondary)] truncate">
                    {note.authorName}
                  </span>
                  <div className="flex items-center gap-1.5 opacity-70 group-hover:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={() => void toggleClientNotePinned(note.id, !note.pinned)}
                      className="font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {note.pinned ? "Desfijar" : "Fijar"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeClientNote(note.id)}
                      aria-label="Eliminar nota"
                      className="text-rose-500 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
                  {note.body}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Bloque 2: Historial de cambios (Git Unified Diff) */}
      <section className="rounded-[22px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <GitCommitHorizontal className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)] truncate">
              Historial Git
            </h2>
            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-[var(--bg-canvas)] text-[var(--text-muted)]">
              {visibleHistory.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setHistoryFilter((v) => (v === "all" ? "tab" : "all"))}
            className="rounded-lg px-2 py-1 text-[10px] font-bold text-[var(--text-secondary)] hover:bg-[var(--bg-canvas)] cursor-pointer transition-colors"
          >
            {historyFilter === "all" ? "Todo" : "Esta solapa"}
          </button>
        </div>

        <details className="group rounded-xl border border-[var(--border-subtle)]/80 bg-[var(--bg-canvas)] px-2.5 py-2">
          <summary className="cursor-pointer text-[10px] font-bold text-[var(--text-secondary)] list-none [&::-webkit-details-marker]:hidden">
            ¿Cómo leer los colores?{" "}
            <span className="font-normal text-[var(--text-muted)] group-open:hidden">
              (sin saber Git)
            </span>
          </summary>
          <ul className="mt-2 space-y-1.5 text-[10px] leading-relaxed text-[var(--text-secondary)]">
            <li>
              <span className="font-bold text-rose-600 dark:text-rose-400">Rojo con −</span>: lo que{" "}
              <strong className="font-bold text-[var(--text-primary)]">había antes</strong> y se
              quitó o reemplazó.
            </li>
            <li>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">Verde con +</span>:
              lo que{" "}
              <strong className="font-bold text-[var(--text-primary)]">quedó nuevo</strong> después
              del cambio.
            </li>
            <li>
              <span className="font-bold text-sky-700 dark:text-sky-300">Azul con @@</span>: marca
              de formato (estilo Git) que indica{" "}
              <strong className="font-bold text-[var(--text-primary)]">dónde empieza este bloque</strong>
              ; no es contenido del cliente — podés ignorarla si solo querés ver antes/después.
            </li>
            <li>
              <span className="font-mono font-bold text-[var(--text-primary)]">+1 −1</span> en la
              esquina: resumen de cuántas líneas se agregaron (+) y se sacaron (−).
            </li>
          </ul>
        </details>

        {visibleHistory.length === 0 ? (
          <p className="text-[11px] text-[var(--text-muted)] py-1 leading-relaxed">
            Los cambios de texto (brief, protocolo, solapas) y de webs/redes al guardar generan un
            commit con diff unificado (`+` / `-`) acá.
          </p>
        ) : (
          <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-0.5">
            {visibleHistory.map((entry) => {
              const diff = buildGitUnifiedDiff(entry.previousText, entry.newText);
              const isOpen = Boolean(expandedIds[entry.id]);

              return (
                <div
                  key={entry.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-hidden"
                >
                  {/* Cabecera estilo commit */}
                  <button
                    type="button"
                    onClick={() => toggleExpand(entry.id)}
                    className="w-full px-3 py-2 text-left flex items-start justify-between gap-2 hover:bg-[var(--bg-surface)]/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-start gap-1.5 min-w-0">
                      {isOpen ? (
                        <ChevronDown className="w-3.5 h-3.5 mt-0.5 text-[var(--text-muted)] shrink-0" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 mt-0.5 text-[var(--text-muted)] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-bold text-[var(--text-primary)] truncate">
                            {entry.authorName}
                          </span>
                          <span className="rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)]">
                            {entry.sectionLabel}
                          </span>
                        </div>
                        <span className="block font-mono text-[10px] text-[var(--text-muted)] mt-0.5">
                          {formatCompactDate(entry.createdAt)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 font-mono text-[10px] font-bold shrink-0">
                      {diff.additions > 0 && (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          +{diff.additions}
                        </span>
                      )}
                      {diff.deletions > 0 && (
                        <span className="text-rose-600 dark:text-rose-400">
                          -{diff.deletions}
                        </span>
                      )}
                    </div>
                  </button>

                  {/* Bloque de código Unified Diff */}
                  {isOpen && diff.rows.length > 0 && (
                    <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] font-mono text-[10.5px] leading-[1.45] overflow-x-auto">
                      {diff.rows.map((row, i) => {
                        if (row.kind === "hunk") {
                          return (
                            <div
                              key={i}
                              className="dossier-git-diff-hunk px-2.5 py-1 border-y border-[var(--border-subtle)]/60 select-none text-[10px]"
                            >
                              {row.text}
                            </div>
                          );
                        }

                        const isAdd = row.kind === "added";
                        const isDel = row.kind === "removed";

                        return (
                          <div
                            key={i}
                            className={`flex items-stretch ${
                              isAdd
                                ? "dossier-git-diff-line--add"
                                : isDel
                                  ? "dossier-git-diff-line--del"
                                  : "text-[var(--text-secondary)] bg-[var(--bg-surface)]"
                            }`}
                          >
                            <span className="dossier-git-diff-gutter w-7 shrink-0 px-1 py-0.5 text-right select-none border-r border-[var(--border-subtle)]/50">
                              {row.oldLine ?? ""}
                            </span>
                            <span className="dossier-git-diff-gutter w-7 shrink-0 px-1 py-0.5 text-right select-none border-r border-[var(--border-subtle)]/50">
                              {row.newLine ?? ""}
                            </span>
                            <span
                              className={`w-4 shrink-0 text-center py-0.5 select-none ${
                                isAdd
                                  ? "dossier-git-diff-sign--add"
                                  : isDel
                                    ? "dossier-git-diff-sign--del"
                                    : "opacity-40"
                              }`}
                            >
                              {isAdd ? "+" : isDel ? "-" : " "}
                            </span>
                            <span className="flex-1 px-1.5 py-0.5 whitespace-pre-wrap break-words">
                              {row.text || " "}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </aside>
  );
}
