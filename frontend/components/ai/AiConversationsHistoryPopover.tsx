"use client";

import React, { useState } from "react";
import { MessageSquare, Trash2, X } from "lucide-react";

export interface SavedAiTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  thinking?: string;
  displayLabel: string;
  timestamp: string;
  latencyMs?: number | null;
}

export interface SavedAiConversation {
  id: string;
  client_id: string;
  client_name: string;
  preset: string;
  preset_label: string;
  provider: string;
  model_id: string;
  title: string;
  messages: SavedAiTurn[];
  created_at: string;
  updated_at: string;
}

function relativeTime(iso: string): string {
  const diffMs = Math.max(0, Date.now() - Date.parse(iso));
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "ahora";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

function formatHm(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--";
  return d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
}

interface Props {
  conversations: SavedAiConversation[];
  activeId: string | null;
  onSelect: (conv: SavedAiConversation) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

/**
 * Selector de conversaciones guardadas en Supabase con vista previa en hover
 * (estilo Antigravity: muestra los turnos recientes con hora y resumen).
 */
export function AiConversationsHistoryPopover({
  conversations,
  activeId,
  onSelect,
  onDelete,
  onClose,
}: Props) {
  const [hovered, setHovered] = useState<SavedAiConversation | null>(null);

  return (
    <div className="relative flex flex-col border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/95 px-4 py-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
          <MessageSquare className="size-3" />
          Chats guardados ({conversations.length})
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar historial"
          className="cursor-pointer rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          <X className="size-3.5" />
        </button>
      </div>

      {conversations.length === 0 ? (
        <p className="py-2 text-xs text-[var(--text-muted)]">
          Todavía no hay conversaciones guardadas.
        </p>
      ) : (
        <div className="relative grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
            {conversations.map((conv) => {
              const active = conv.id === activeId;
              return (
                <div
                  key={conv.id}
                  onMouseEnter={() => setHovered(conv)}
                  className={`group flex items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 transition-colors ${
                    active
                      ? "border-[var(--ui-accent)] bg-[var(--ui-accent-soft)]/45"
                      : "border-transparent hover:border-[var(--border-subtle)] hover:bg-[var(--bg-surface)]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(conv)}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                  >
                    <p className="truncate text-[11.5px] font-semibold text-[var(--text-primary)]">
                      {conv.title}
                    </p>
                    <p className="truncate text-[10px] text-[var(--text-muted)]">
                      {conv.client_name} · {conv.messages.length} msgs · {relativeTime(conv.updated_at)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(conv.id);
                    }}
                    aria-label="Eliminar chat"
                    className="cursor-pointer rounded p-1 text-[var(--text-muted)] opacity-0 transition-opacity hover:text-rose-500 group-hover:opacity-100"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Vista previa estilo Antigravity del último mensaje / turnos */}
          <div className="hidden sm:flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5">
            {hovered ? (
              <div className="space-y-1.5">
                <div>
                  <p className="truncate text-[11.5px] font-bold text-[var(--text-primary)]">
                    {hovered.title}
                  </p>
                  <p className="text-[9.5px] text-[var(--text-muted)]">
                    {hovered.provider} · {hovered.model_id} · {hovered.messages.length} turnos
                  </p>
                </div>
                <div className="max-h-28 space-y-1 overflow-y-auto border-t border-[var(--border-subtle)] pt-1.5">
                  {hovered.messages.slice(-5).map((m) => (
                    <div key={m.id} className="flex items-start gap-2 text-[10px] leading-snug">
                      <span className="shrink-0 font-mono text-[9.5px] text-[var(--text-muted)]">
                        {formatHm(m.timestamp)}
                      </span>
                      <p className="truncate text-[var(--text-secondary)]">
                        {m.role === "user" ? m.content : m.content.replace(/[#*`]/g, "").slice(0, 90)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="my-auto text-center text-[10.5px] text-[var(--text-muted)]">
                Pasá el mouse por un chat para ver los últimos mensajes.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
