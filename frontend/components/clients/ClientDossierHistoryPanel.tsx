"use client";

import React, { useEffect, useState } from "react";
import { History, Pin, Plus } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { ClientDossierHistoryEntry } from "@/lib/types";
import { getSupabaseClient } from "@/lib/supabase/client";
import { fetchClientDossierHistory } from "@/lib/supabase/roadmapSync";

interface DiffLine {
  type: "same" | "added" | "removed";
  text: string;
}

/**
 * Diff línea por línea liviano (rojo/verde) para mostrar cambios exactos
 * en la Ficha 360° del cliente.
 */
function computeLineDiff(beforeText: string, afterText: string): DiffLine[] {
  const before = beforeText ? beforeText.split("\n") : [];
  const after = afterText ? afterText.split("\n") : [];
  const beforeSet = new Set(before);
  const afterSet = new Set(after);
  const lines: DiffLine[] = [];

  for (const line of before) {
    if (!afterSet.has(line) && line.trim()) {
      lines.push({ type: "removed", text: line });
    }
  }
  for (const line of after) {
    if (!beforeSet.has(line) && line.trim()) {
      lines.push({ type: "added", text: line });
    }
  }
  if (lines.length === 0 && beforeText !== afterText) {
    if (beforeText) lines.push({ type: "removed", text: beforeText });
    if (afterText) lines.push({ type: "added", text: afterText });
  }
  return lines.slice(0, 24);
}

export function ClientDossierHistoryPanel({
  clientId,
  activeSection,
}: {
  clientId: string;
  activeSection: string;
}) {
  const { clientNotes, addDirectClientNote, toggleClientNotePinned, removeClientNote } =
    useAppStore();
  const [history, setHistory] = useState<ClientDossierHistoryEntry[]>([]);
  const [noteBody, setNoteBody] = useState("");
  const [noteScope, setNoteScope] = useState<"general" | "section">("general");
  const [savingNote, setSavingNote] = useState(false);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let cancelled = false;
    void fetchClientDossierHistory(supabase, clientId).then((rows) => {
      if (!cancelled) setHistory(rows);
    });
    return () => {
      cancelled = true;
    };
  }, [clientId]);

  const notesForClient = clientNotes.filter((n) => n.clientId === clientId);

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteBody.trim()) return;
    setSavingNote(true);
    const key = noteScope === "section" ? activeSection : "general";
    const ok = await addDirectClientNote(clientId, noteBody, key, true);
    setSavingNote(false);
    if (ok) setNoteBody("");
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Notas fijadas por cliente / solapa */}
      <div className="lg:col-span-5 rounded-[24px] bg-white border border-[#E6E2D8] p-5 space-y-3">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] inline-flex items-center gap-1.5">
          <Pin className="w-3.5 h-3.5 text-[#F59E0B]" /> Notas fijadas (Ficha y Chat)
        </h2>

        <form onSubmit={handleAddNote} className="space-y-2">
          <div className="flex gap-1.5">
            <select
              value={noteScope}
              onChange={(e) => setNoteScope(e.target.value as "general" | "section")}
              className="rounded-xl border border-[#E6E2D8] bg-[#FAF8F3] px-2.5 py-1.5 text-[11px] font-bold"
            >
              <option value="general">Nota general</option>
              <option value="section">Nota de solapa actual</option>
            </select>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              placeholder="Agregar nota fija rápida..."
              className="flex-1 rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={savingNote}
              className="rounded-xl bg-[#141413] text-white px-3 py-2 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <Plus className="w-3.5 h-3.5" /> Fijar
            </button>
          </div>
        </form>

        <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
          {notesForClient.length === 0 ? (
            <p className="text-xs text-[#9A968E]">
              Todavía no hay notas fijadas para este cliente.
            </p>
          ) : (
            notesForClient.map((note) => (
              <div
                key={note.id}
                className={`rounded-xl border p-3 space-y-1 ${
                  note.pinned
                    ? "bg-[#FCE694]/30 border-[#EED06B]"
                    : "bg-[#FAF8F3] border-[#E6E2D8]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-[#141413]">
                    {note.authorName} · {note.sectionKey || "general"}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void toggleClientNotePinned(note.id, !note.pinned)}
                      className="text-[10px] font-bold text-[#5C5A55] hover:text-[#141413] cursor-pointer"
                    >
                      {note.pinned ? "Desfijar" : "Fijar"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeClientNote(note.id)}
                      className="text-[10px] font-bold text-[#7C2D12] cursor-pointer"
                    >
                      Borrar
                    </button>
                  </div>
                </div>
                <p className="text-xs text-[#141413] whitespace-pre-wrap">{note.body}</p>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Historial de cambios con diff línea por línea */}
      <div className="lg:col-span-7 rounded-[24px] bg-white border border-[#E6E2D8] p-5 space-y-3">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55] inline-flex items-center gap-1.5">
          <History className="w-3.5 h-3.5" /> Historial de cambios (Diff línea por línea)
        </h2>

        {history.length === 0 ? (
          <p className="text-xs text-[#9A968E]">
            Cuando edites el Brief, Protocolo, Estrategia o Solapas personalizadas, aquí verás los cambios en rojo/verde.
          </p>
        ) : (
          <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
            {history.map((entry) => {
              const diff = computeLineDiff(entry.previousText, entry.newText);
              return (
                <div
                  key={entry.id}
                  className="rounded-xl border border-[#E6E2D8] bg-[#FAF8F3] p-3 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-[#141413]">
                      {entry.sectionLabel} · por {entry.authorName}
                    </span>
                    <span className="font-mono text-[10px] text-[#9A968E]">
                      {new Date(entry.createdAt).toLocaleString("es-AR")}
                    </span>
                  </div>
                  <div className="space-y-1 font-mono text-[11px]">
                    {diff.map((line, i) => (
                      <div
                        key={i}
                        className={`rounded px-2 py-0.5 whitespace-pre-wrap break-words ${
                          line.type === "added"
                            ? "bg-[#DCFCE7] text-[#166534]"
                            : "bg-[#FEE2E2] text-[#991B1B] line-through"
                        }`}
                      >
                        {line.type === "added" ? "+ " : "- "}
                        {line.text}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
