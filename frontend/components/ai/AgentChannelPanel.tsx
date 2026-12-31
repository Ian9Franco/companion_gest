"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bot, CheckCircle2, Circle, RefreshCw } from "lucide-react";

interface AgentMessageRow {
  id: string;
  client_id: string | null;
  from_agent_badge: string;
  to_agent_label: string | null;
  kind: "chat" | "handoff" | "status";
  status: "open" | "done";
  body: string;
  created_at: string;
}

const KIND_LABELS: Record<AgentMessageRow["kind"], string> = {
  chat: "Chat",
  handoff: "Handoff",
  status: "Estado",
};

/**
 * Vista auditable bajo demanda del canal privado de coordinación entre agentes MCP.
 * Mantiene limpia la interfaz humana principal, pero permite revisar y resolver handoffs en 1 clic.
 */
export function AgentChannelPanel() {
  const [messages, setMessages] = useState<AgentMessageRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<"all" | "handoff" | "chat" | "status">("all");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = filter === "all" ? "" : `?kind=${filter}`;
      const res = await fetch(`/api/mcp/channel${qs}`, { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        messages?: AgentMessageRow[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "No se pudo cargar el canal de agentes.");
        return;
      }
      setMessages(data.messages ?? []);
    } catch {
      setError("Error de red al consultar el canal de agentes.");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    const t = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const toggleStatus = async (row: AgentMessageRow) => {
    const nextStatus = row.status === "done" ? "open" : "done";
    const res = await fetch("/api/mcp/channel", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: row.id, status: nextStatus }),
    });
    if (res.ok) await load();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          {(["all", "handoff", "chat", "status"] as const).map((key) => {
            const active = filter === key;
            const label = key === "all" ? "Todo" : KIND_LABELS[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`cursor-pointer rounded-full border px-2.5 py-1 text-[10.5px] font-bold transition-colors ${
                  active
                    ? "border-transparent bg-[var(--ui-accent)] text-[var(--ui-on-accent)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 text-[10.5px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <RefreshCw className={`size-3 ${loading ? "animate-spin" : ""}`} />
          Actualizar
        </button>
      </div>

      {error ? (
        <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11.5px] font-semibold text-rose-500">
          {error}
        </p>
      ) : messages.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] py-8 text-center text-xs text-[var(--text-muted)]">
          <Bot className="mx-auto mb-2 size-5 opacity-60" />
          <p>Sin actividad en el canal de agentes todavía.</p>
          <p className="mt-1 text-[10.5px]">
            Los agentes usan <code>agent_post_message</code> y <code>agent_read_messages</code> para coordinar sin ensuciar tu chat.
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {messages.map((m) => (
            <li
              key={m.id}
              className={`rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3 space-y-1.5 ${
                m.status === "done" ? "opacity-65" : ""
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="rounded-full bg-[var(--ui-accent-soft)] px-2 py-0.5 text-[9.5px] font-bold text-[var(--ui-accent-ink)]">
                    {KIND_LABELS[m.kind]}
                  </span>
                  <span className="truncate text-[11px] font-bold text-[var(--text-primary)]">
                    {m.from_agent_badge}
                  </span>
                  {m.to_agent_label ? (
                    <span className="text-[10.5px] text-[var(--text-muted)]">
                      → {m.to_agent_label}
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">
                    {new Date(m.created_at).toLocaleTimeString("es-AR", {
                      hour: "2-digit",
                      minute: "2-digit",
                      hour12: false,
                    })}
                  </span>
                  <button
                    type="button"
                    onClick={() => void toggleStatus(m)}
                    title={m.status === "done" ? "Reabrir" : "Marcar resuelto"}
                    className="cursor-pointer text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {m.status === "done" ? (
                      <CheckCircle2 className="size-4 text-emerald-500" />
                    ) : (
                      <Circle className="size-4" />
                    )}
                  </button>
                </div>
              </div>
              <p className="whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-secondary)]">
                {m.body}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
