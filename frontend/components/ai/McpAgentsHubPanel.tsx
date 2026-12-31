"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bot, Check, Copy, KeyRound, Loader2, PlugZap, Plus, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import { SlidingGroup } from "@/components/ui/SlidingGroup";
import { edgeLightProps } from "@/components/ui/EdgeLight";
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
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-2.5">
        <SlidingGroup
          aria-label="Subsecciones de Agentes MCP"
          className="centro-ia-tab-rail inline-flex flex-wrap items-center gap-0.5 rounded-2xl p-1"
        >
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
              aria-pressed={tab === id}
              onClick={() => setTab(id)}
              className="ui-option inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold"
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          ))}
        </SlidingGroup>
        <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
          <ShieldCheck className="size-3" />
          SHA-256
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={tab}
            initial={{ opacity: 0.4, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="space-y-4"
          >
            {tab === "channel" ? (
              <AgentChannelPanel />
            ) : tab === "skills" ? (
              <McpMySkillsPanel />
            ) : (
              <>
                <div className="centro-ia-card rounded-2xl p-3.5 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <div className="ui-modal-icon-badge flex size-8 shrink-0 items-center justify-center rounded-xl">
                      <KeyRound className="size-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--text-primary)]">
                        Nuevo token personal · {flavorName}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        Conectá Antigravity, Cursor, Claude o Grok con trazabilidad real bajo tu usuario.
                      </p>
                    </div>
                  </div>
                  <form onSubmit={handleCreate} className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={agentLabel}
                      onChange={(e) => setAgentLabel(e.target.value)}
                      placeholder="Nombre del agente (ej. Cursor, Grok)"
                      className="centro-ia-well min-w-[160px] flex-1 rounded-xl px-3 py-2 text-xs font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--ui-accent)]/40"
                    />
                    <button
                      type="submit"
                      disabled={creating || !agentLabel.trim()}
                      {...edgeLightProps<HTMLButtonElement>()}
                      className="ui-edge-light ai-metal-btn inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold text-[var(--text-primary)] disabled:opacity-50"
                    >
                      <span className="relative z-10 inline-flex items-center gap-1.5">
                        {creating ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
                        Generar token
                      </span>
                    </button>
                  </form>
                </div>

                {error && (
                  <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                    {error}
                  </p>
                )}

                {freshToken && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="space-y-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/8 p-3.5 shadow-[0_12px_32px_-16px_rgba(16,185,129,0.4)]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-[11.5px] font-bold text-emerald-700 dark:text-emerald-300">
                        <span className="size-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.9)]" />
                        Token generado (visible una sola vez)
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <code className="centro-ia-well min-w-0 flex-1 truncate rounded-xl px-3 py-2 font-mono text-[11px] text-[var(--text-primary)]">
                        {freshToken}
                      </code>
                      <button
                        type="button"
                        onClick={() => void copyText("token", freshToken)}
                        className="centro-ia-card inline-flex h-8.5 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-[11px] font-bold text-[var(--text-primary)]"
                      >
                        {copiedId === "token" ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
                        {copiedId === "token" ? "Copiado" : "Copiar"}
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                          Configuración JSON lista para pegar
                        </span>
                        <button
                          type="button"
                          onClick={() => void copyText("json", snippetJson)}
                          className="inline-flex cursor-pointer items-center gap-1 text-[10.5px] font-bold text-[var(--ui-accent-ink)] hover:opacity-80"
                        >
                          {copiedId === "json" ? <Check className="size-3" /> : <Copy className="size-3" />}
                          {copiedId === "json" ? "Copiado" : "Copiar JSON"}
                        </button>
                      </div>
                      <pre className="centro-ia-well max-h-40 overflow-auto rounded-xl p-3 font-mono text-[10.5px] leading-relaxed text-[var(--text-primary)]">
                        {snippetJson}
                      </pre>
                    </div>
                  </motion.div>
                )}

                <McpSetupGuide mcpUrl={mcpUrl} token={freshToken} />

                <div className="space-y-2.5">
                  <h3 className="flex items-center justify-between text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                    <span>Tus tokens</span>
                    <span className="rounded-full bg-[var(--ui-accent-soft)] px-2 py-0.5 font-mono text-[10px] text-[var(--ui-accent-ink)]">
                      {keys.length}
                    </span>
                  </h3>
                  {loading ? (
                    <div className="flex items-center gap-2 py-4 text-xs text-[var(--text-muted)]">
                      <Loader2 className="size-4 animate-spin" /> Cargando tokens...
                    </div>
                  ) : keys.length === 0 ? (
                    <div className="centro-ia-card rounded-2xl border-dashed py-6 text-center text-xs text-[var(--text-muted)]">
                      Todavía no creaste tokens MCP para tu usuario.
                    </div>
                  ) : (
                    keys.map((k) => {
                      const active = k.enabled && !k.revoked_at;
                      return (
                        <div
                          key={k.id}
                          {...edgeLightProps<HTMLDivElement>()}
                          className={`ui-edge-light centro-ia-card flex items-center justify-between gap-3 rounded-2xl p-3.5 ${
                            !active ? "opacity-55" : ""
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div
                              className={`flex size-9 shrink-0 items-center justify-center rounded-xl border ${
                                active
                                  ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400"
                                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 text-[var(--text-muted)]"
                              }`}
                            >
                              <Bot className="size-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="truncate text-xs font-extrabold text-[var(--text-primary)]">
                                  {k.agent_label}
                                </p>
                                <span className="centro-ia-well rounded-md px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                                  {k.token_prefix}…
                                </span>
                              </div>
                              <p className="mt-0.5 flex items-center gap-1.5 text-[10.5px] text-[var(--text-muted)]">
                                <span
                                  className={`size-1.5 rounded-full ${
                                    active
                                      ? "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.85)]"
                                      : "bg-[var(--text-muted)]"
                                  }`}
                                />
                                {active ? "Activo" : "Revocado"}
                                {k.last_used_at
                                  ? ` · Último uso ${new Date(k.last_used_at).toLocaleString("es-AR")}`
                                  : " · Sin uso aún"}
                              </p>
                            </div>
                          </div>
                          {active && (
                            <button
                              type="button"
                              onClick={() => void handleRevoke(k.id)}
                              aria-label={`Revocar ${k.agent_label}`}
                              className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-xl border border-[var(--border-subtle)] text-[var(--text-muted)] transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-500"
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
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
