"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bot, Check, Copy, Loader2, PlugZap, Plus, Sparkles, Trash2 } from "lucide-react";
import { AgentChannelPanel } from "./AgentChannelPanel";
import { McpMySkillsPanel } from "./McpMySkillsPanel";
import { McpSetupGuide } from "./McpSetupGuide";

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

interface McpAgentsHubPanelProps {
  flavorName: string;
  initialTab?: "tokens" | "channel" | "skills";
}

/**
 * Panel reutilizable del Hub de Agentes MCP (Tokens, Canal Agentes y Skills personales/compartidas).
 * Se embebe tanto dentro del Centro IA como en el modal rápido MCP.
 */
export function McpAgentsHubPanel({
  flavorName,
  initialTab = "tokens",
}: McpAgentsHubPanelProps) {
  const [tab, setTab] = useState<"tokens" | "channel" | "skills">(initialTab);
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
    if (tab !== "tokens") return;
    const timer = window.setTimeout(() => void loadKeys(), 0);
    return () => window.clearTimeout(timer);
  }, [tab, loadKeys]);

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
    const res = await fetch(`/api/mcp/keys?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) await loadKeys();
    else setError("No se pudo revocar el token.");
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

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-1 border-b border-[var(--border-subtle)] px-5 py-2">
        {(
          [
            { id: "tokens", label: "Tokens MCP", icon: PlugZap },
            { id: "channel", label: "Canal Agentes", icon: Bot },
            { id: "skills", label: "Skills", icon: Sparkles },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
              tab === id
                ? "bg-[var(--ui-accent-soft)] text-[var(--ui-accent-ink)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Icon className="size-3.5" />
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {tab === "channel" ? (
          <AgentChannelPanel />
        ) : tab === "skills" ? (
          <McpMySkillsPanel />
        ) : (
          <>
            <p className="text-[11px] text-[var(--text-muted)]">
              Conectá Antigravity, Cursor, Claude o Grok a <strong className="text-[var(--text-primary)]">{flavorName}</strong> con un token personal cifrado (SHA-256).
            </p>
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
                {creating ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
                Generar token
              </button>
            </form>

            {error && (
              <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                {error}
              </p>
            )}

            {freshToken && (
              <div className="space-y-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-3">
                <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                  Token generado (se muestra una sola vez):
                </p>
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-lg bg-black/5 px-2.5 py-1.5 font-mono text-[11px] dark:bg-white/5">
                    {freshToken}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyText("token", freshToken)}
                    className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 text-[11px] font-bold"
                  >
                    {copiedId === "token" ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
                    Copiar
                  </button>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold text-[var(--text-muted)]">
                      Configuración JSON para tu cliente MCP:
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyText("json", snippetJson)}
                      className="inline-flex cursor-pointer items-center gap-1 text-[10.5px] font-bold text-[var(--ui-accent-ink)]"
                    >
                      {copiedId === "json" ? <Check className="size-3" /> : <Copy className="size-3" />}
                      Copiar JSON
                    </button>
                  </div>
                  <pre className="max-h-40 overflow-auto rounded-lg bg-black/5 p-2.5 font-mono text-[10.5px] dark:bg-white/5">
                    {snippetJson}
                  </pre>
                </div>
              </div>
            )}

            <McpSetupGuide mcpUrl={mcpUrl} token={freshToken} />

            <div className="space-y-2">
              <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                Tus tokens ({keys.length})
              </h3>
              {loading ? (
                <div className="flex items-center gap-2 py-4 text-xs text-[var(--text-muted)]">
                  <Loader2 className="size-4 animate-spin" /> Cargando...
                </div>
              ) : keys.length === 0 ? (
                <p className="py-2 text-xs text-[var(--text-muted)]">
                  Todavía no creaste tokens MCP para tu usuario.
                </p>
              ) : (
                keys.map((k) => {
                  const active = k.enabled && !k.revoked_at;
                  return (
                    <div
                      key={k.id}
                      className={`flex items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/40 p-3 ${
                        !active ? "opacity-55" : ""
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                          {k.agent_label}
                          <span className="ml-2 font-mono text-[10px] font-normal text-[var(--text-muted)]">
                            {k.token_prefix}…
                          </span>
                        </p>
                        <p className="text-[10.5px] text-[var(--text-muted)]">
                          {active ? "Activo" : "Revocado"}
                          {k.last_used_at
                            ? ` · Último uso: ${new Date(k.last_used_at).toLocaleString("es-AR")}`
                            : " · Sin uso aún"}
                        </p>
                      </div>
                      {active && (
                        <button
                          type="button"
                          onClick={() => void handleRevoke(k.id)}
                          aria-label={`Revocar ${k.agent_label}`}
                          className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-rose-500/40 hover:text-rose-600"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
