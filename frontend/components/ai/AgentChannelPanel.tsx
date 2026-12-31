"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bot, CheckCircle2, Circle, RefreshCw } from "lucide-react";
import { edgeLightProps } from "@/components/ui/EdgeLight";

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
        <div className="centro-ia-tab-rail inline-flex flex-wrap items-center gap-0.5 rounded-2xl p-1">
          {(["all", "handoff", "chat", "status"] as const).map((key) => {
            const active = filter === key;
            const label = key === "all" ? "Todo" : KIND_LABELS[key];
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`cursor-pointer rounded-xl px-2.5 py-1 text-[10.5px] font-bold transition-colors ${
                  active
                    ? "bg-[var(--ui-accent-soft)] text-[var(--ui-accent-ink)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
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
          className="centro-ia-card inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-[10.5px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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
        <div className="centro-ia-card rounded-2xl border-dashed py-8 text-center text-xs text-[var(--text-muted)]">
          <div className="ui-modal-icon-badge mx-auto mb-2.5 flex size-10 items-center justify-center rounded-2xl">
            <Bot className="size-5" />
          </div>
          <p className="font-bold text-[var(--text-primary)]">Canal de agentes limpio</p>
          <p className="mx-auto mt-1 max-w-xs text-[10.5px] leading-relaxed">
            Los agentes usan <code className="font-mono text-[var(--ui-accent-ink)]">agent_post_message</code> y{" "}
            <code className="font-mono text-[var(--ui-accent-ink)]">agent_read_messages</code> para coordinar sin ensuciar tu chat.
          </p>
        </div>
      ) : (
        <ul className="space-y-2.5">
          {messages.map((m) => (
            <li
              key={m.id}
              {...edgeLightProps<HTMLLIElement>()}
              className={`ui-edge-light centro-ia-card rounded-2xl p-3.5 space-y-2 ${
                m.status === "done" ? "opacity-60" : ""
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  <span className="rounded-full border border-[var(--ui-accent-border)] bg-[var(--ui-accent-soft)] px-2 py-0.5 text-[9.5px] font-extrabold text-[var(--ui-accent-ink)]">
                    {KIND_LABELS[m.kind]}
                  </span>
                  <span className="truncate text-[11.5px] font-bold text-[var(--text-primary)]">
                    {m.from_agent_badge}
                  </span>
                  {m.to_agent_label ? (
                    <span className="text-[10.5px] text-[var(--text-muted)]">
                      → {m.to_agent_label}
                    </span>
                  ) : null}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="centro-ia-well rounded-md px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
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
