"use client";

import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Bot, Check, Copy, Loader2, PlugZap, Plus, Trash2, X } from "lucide-react";
import { AgentChannelPanel } from "./AgentChannelPanel";

interface McpKeyRow {
  id: string;
  agent_label: string;
  owner_name: string;
  token_prefix: string;
  scopes: string[];
  enabled: boolean;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

interface McpKeysModalProps {
  open: boolean;
  onClose: () => void;
  flavorName: string;
}

export function McpKeysModal({ open, onClose, flavorName }: McpKeysModalProps) {
  const [tab, setTab] = useState<"tokens" | "channel">("tokens");
  const [keys, setKeys] = useState<McpKeyRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [agentLabel, setAgentLabel] = useState("Antigravity");
  const [freshToken, setFreshToken] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadKeys = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/mcp/keys", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        keys?: McpKeyRow[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "No se pudieron cargar los tokens MCP.");
        return;
      }
      setKeys(data.keys ?? []);
    } catch {
      setError("Error de red al consultar tokens MCP.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      void loadKeys();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, loadKeys]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentLabel.trim() || creating) return;
    setCreating(true);
    setError(null);
    setFreshToken(null);
    try {
      const res = await fetch("/api/mcp/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentLabel: agentLabel.trim() }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.token) {
        setError(data.error || "No se pudo crear el token MCP.");
        return;
      }
      setFreshToken(data.token);
      await loadKeys();
    } catch {
      setError("Error de red al crear token MCP.");
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id: string) => {
    setError(null);
    const res = await fetch(`/api/mcp/keys?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadKeys();
    } else {
      setError("No se pudo revocar el token.");
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((cur) => (cur === key ? null : cur)), 2000);
    } catch {
      /* ignore */
    }
  };

  const mcpUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/mcp`
      : "https://tu-dominio/api/mcp";

  const snippetJson = freshToken
    ? JSON.stringify(
        {
          mcpServers: {
            "companion-gest": {
              url: mcpUrl,
              headers: { Authorization: `Bearer ${freshToken}` },
            },
          },
        },
        null,
        2,
      )
    : "";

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
                  <span>Conectar Agentes MCP · {flavorName}</span>
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Tokens personales cifrados (SHA-256) para Antigravity, Cursor, Claude o Grok.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar tokens MCP"
                className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-xl border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="size-4" />
              </button>
            </header>

            <div className="flex items-center gap-1 border-b border-[var(--border-subtle)] px-5 py-2">
              <button
                type="button"
                onClick={() => setTab("tokens")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  tab === "tokens"
                    ? "bg-[var(--ui-accent-soft)] text-[var(--ui-accent-ink)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <PlugZap className="size-3.5" />
                Tokens MCP
              </button>
              <button
                type="button"
                onClick={() => setTab("channel")}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                  tab === "channel"
                    ? "bg-[var(--ui-accent-soft)] text-[var(--ui-accent-ink)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Bot className="size-3.5" />
                Canal Agentes
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {tab === "channel" ? (
                <AgentChannelPanel />
              ) : (
                <>
              <form onSubmit={handleCreate} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={agentLabel}
                  onChange={(e) => setAgentLabel(e.target.value)}
                  placeholder="Nombre del agente (ej. Cursor, Grok)"
                  className="ai-prompt-surface min-w-[160px] flex-1 rounded-xl px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={creating || !agentLabel.trim()}
                  className="ui-action inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold disabled:opacity-50"
                >
                  {creating ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Plus className="size-3.5" />
                  )}
                  Generar token
                </button>
              </form>

              {error ? (
                <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11.5px] font-semibold text-rose-500">
                  {error}
                </p>
              ) : null}

              {freshToken ? (
                <div className="space-y-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3">
                  <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    Token creado — copialo ahora (no se volverá a mostrar):
                  </p>
                  <div className="flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--text-primary)]">
                      {freshToken}
                    </code>
                    <button
                      type="button"
                      onClick={() => void copyText("token", freshToken)}
                      className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-bold"
                    >
                      {copiedId === "token" ? <Check className="size-3" /> : <Copy className="size-3" />}
                      {copiedId === "token" ? "Copiado" : "Token"}
                    </button>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[10.5px] text-[var(--text-muted)]">
                      Endpoint: <code>{mcpUrl}</code>
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyText("json", snippetJson)}
                      className="inline-flex cursor-pointer items-center gap-1 text-[10.5px] font-bold text-[var(--ui-accent-ink)] hover:underline"
                    >
                      {copiedId === "json" ? <Check className="size-3" /> : <Copy className="size-3" />}
                      {copiedId === "json" ? "JSON copiado" : "Copiar JSON MCP"}
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="space-y-2">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Tus tokens activos ({keys.filter((k) => k.enabled && !k.revoked_at).length})
                </p>
                {loading ? (
                  <p className="py-4 text-center text-xs text-[var(--text-muted)]">Cargando…</p>
                ) : keys.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[var(--text-muted)]">
                    Todavía no creaste tokens MCP en esta agencia.
                  </p>
                ) : (
                  <ul className="space-y-1.5">
                    {keys.map((k) => {
                      const active = k.enabled && !k.revoked_at;
                      return (
                        <li
                          key={k.id}
                          className={`flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3 py-2 ${
                            active ? "" : "opacity-50"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                              {k.owner_name} · Agente ({k.agent_label})
                            </p>
                            <p className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                              {k.token_prefix}
                              {!active ? " · REVOCADO" : ""}
                              {k.last_used_at
                                ? ` · uso ${new Date(k.last_used_at).toLocaleDateString("es-AR")}`
                                : " · sin uso"}
                            </p>
                          </div>
                          {active ? (
                            <button
                              type="button"
                              onClick={() => void handleRevoke(k.id)}
                              title="Revocar token"
                              aria-label="Revocar token"
                              className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg text-rose-500 hover:bg-rose-500/10"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
