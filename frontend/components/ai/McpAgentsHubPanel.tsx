"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, KeyRound, Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import {
  ALLOWED_EXPIRY_DAYS,
  ALL_MCP_SCOPES,
  type McpExpiryDays,
  type McpScope,
} from "@/lib/mcp/agentKeys";
import {
  buildBashNodeMergeCommand,
  buildMcpConfigJson,
  buildMcpEntrySnippet,
  buildMcpServerKey,
  buildPowerShellMergeCommand,
  detectMcpInstallTarget,
  MCP_INSTALL_TARGETS,
  type McpInstallTargetId,
} from "@/lib/mcp/configSnippets";
import { AgentChannelPanel } from "./AgentChannelPanel";
import { CentroIaOverviewStrip } from "./CentroIaOverviewStrip";
import { McpApprovalsPanel } from "./McpApprovalsPanel";
import { McpMySkillsPanel } from "./McpMySkillsPanel";
import { McpSetupGuide } from "./McpSetupGuide";

const SCOPE_LABELS: Record<McpScope, string> = {
  "clients:read": "Clientes (leer)",
  "clients:write": "Clientes (editar/crear*)",
  "tasks:read": "Tareas (leer)",
  "tasks:write": "Tareas (crear/editar)",
  "planner:read": "Planificador (leer)",
  "planner:write": "Planificador (crear/editar)",
  "resources:read": "Recursos (leer)",
  "resources:write": "Recursos (crear/editar)",
};

const READ_ONLY_SCOPES: McpScope[] = [
  "clients:read",
  "tasks:read",
  "planner:read",
  "resources:read",
];
const OPERATIVE_SCOPES: McpScope[] = [
  "clients:read",
  "tasks:read",
  "tasks:write",
  "planner:read",
  "planner:write",
  "resources:read",
];

interface McpKeyRow {
  id: string;
  agent_label: string;
  owner_name: string;
  token_prefix: string;
  scopes: string[];
  enabled: boolean;
  last_used_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

interface McpAgentsHubPanelProps {
  flavorName: string;
  initialTab?: "tokens" | "channel" | "skills";
}

/**
 * Panel reutilizable del Hub de Agentes MCP (estructura tipo ProjectDetailView
 * con Liquid Glass, bordes metálicos animados y guía WebGL Spillway).
 */
export function McpAgentsHubPanel({
  flavorName,
  initialTab = "tokens",
}: McpAgentsHubPanelProps) {
  const [tab, setTab] = useState<"tokens" | "channel" | "skills">(initialTab);
  const [keys, setKeys] = useState<McpKeyRow[]>([]);
  const [flavorId, setFlavorId] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [agentLabel, setAgentLabel] = useState("Antigravity");
  const [selectedScopes, setSelectedScopes] = useState<McpScope[]>([...READ_ONLY_SCOPES]);
  const [expiresInDays, setExpiresInDays] = useState<McpExpiryDays>(30);
  const [rotatingId, setRotatingId] = useState<string | null>(null);
  const [freshToken, setFreshToken] = useState<string | null>(null);
  const [rotatedFromPrefix, setRotatedFromPrefix] = useState<string | null>(null);
  const [installTarget, setInstallTarget] = useState<McpInstallTargetId>("antigravity");
  const [replaceLegacyKey, setReplaceLegacyKey] = useState(true);
  const [nowMs, setNowMs] = useState<number>(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const toggleScope = (scope: McpScope) => {
    setSelectedScopes((prev) =>
      prev.includes(scope)
        ? prev.length > 1
          ? prev.filter((s) => s !== scope)
          : prev
        : [...prev, scope],
    );
  };

  const loadKeys = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/mcp/keys", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        flavor?: string;
        keys?: McpKeyRow[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "No se pudieron cargar los tokens MCP.");
        return;
      }
      if (data.flavor) setFlavorId(data.flavor);
      setKeys(data.keys ?? []);
      setNowMs(Date.now());
    } catch {
      setError("Error de red al consultar tokens MCP.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadKeys(), 0);
    return () => window.clearTimeout(timer);
  }, [loadKeys]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agentLabel.trim() || creating) return;
    setCreating(true);
    setError(null);
    setFreshToken(null);
    setRotatedFromPrefix(null);
    try {
      const res = await fetch("/api/mcp/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentLabel: agentLabel.trim(),
          scopes: selectedScopes,
          expiresInDays,
        }),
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
      setInstallTarget(detectMcpInstallTarget(agentLabel));
      await loadKeys();
    } catch {
      setError("Error de red al crear token MCP.");
    } finally {
      setCreating(false);
    }
  };

  const handleRotate = async (id: string) => {
    setRotatingId(id);
    setError(null);
    setFreshToken(null);
    setRotatedFromPrefix(null);
    try {
      const res = await fetch("/api/mcp/keys", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, expiresInDays }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        rotatedFromPrefix?: string | null;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.token) {
        setError(data.error || "No se pudo renovar el token.");
        return;
      }
      setFreshToken(data.token);
      setRotatedFromPrefix(data.rotatedFromPrefix ?? null);
      const rotatedKey = keys.find((k) => k.id === id);
      if (rotatedKey) {
        setInstallTarget(detectMcpInstallTarget(rotatedKey.agent_label));
      }
      await loadKeys();
    } catch {
      setError("Error de red al renovar el token.");
    } finally {
      setRotatingId(null);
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

  const activeTokensCount = keys.filter((k) => k.enabled && !k.revoked_at).length;

  const mcpUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/mcp`
      : "https://tu-dominio/api/mcp";

  const serverKey = buildMcpServerKey(flavorId);
  const snippetJson = freshToken
    ? buildMcpConfigJson(mcpUrl, freshToken, serverKey)
    : "";
  const entrySnippet = freshToken
    ? buildMcpEntrySnippet(mcpUrl, freshToken, serverKey)
    : "";
  const targetMeta =
    MCP_INSTALL_TARGETS.find((t) => t.id === installTarget) ?? MCP_INSTALL_TARGETS[0]!;
  const mergeOpts = { replacePrefix: rotatedFromPrefix, replaceLegacyKey };
  const autoWinCmd =
    freshToken && targetMeta.mode === "json-merge"
      ? buildPowerShellMergeCommand(
          targetMeta.winPsPathExpr,
          mcpUrl,
          freshToken,
          serverKey,
          mergeOpts,
        )
      : "";
  const autoUnixCmd =
    freshToken && targetMeta.mode === "json-merge"
      ? buildBashNodeMergeCommand(
          targetMeta.unixRelativePath,
          mcpUrl,
          freshToken,
          serverKey,
          mergeOpts,
        )
      : "";
  const claudeCliCmd = freshToken
    ? `claude mcp add --transport http ${serverKey} "${mcpUrl}" --header "Authorization: Bearer ${freshToken}"`
    : "";
  const codexCliCmd = `codex mcp add ${serverKey} --url "${mcpUrl}" --bearer-token-env_var COMPANION_MCP_TOKEN`;
  const codexToml = freshToken
    ? `[mcp_servers.${serverKey}]\nurl = "${mcpUrl}"\nhttp_headers = { Authorization = "Bearer ${freshToken}" }`
    : "";

  return (
    <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
      <CentroIaOverviewStrip
        flavorName={flavorName}
        activeTokensCount={activeTokensCount}
        activeTab={tab}
        onSelectTab={setTab}
      />

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0.4, y: 6 }}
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
              <div className="centro-ia-card space-y-3 rounded-2xl p-4">
                <div className="flex items-start gap-2.5">
                  <div className="ui-modal-icon-badge flex size-8 shrink-0 items-center justify-center rounded-xl">
                    <KeyRound className="size-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[var(--text-primary)]">
                      Generar token personal
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Conectá Antigravity, Codex, Cursor, Claude o Grok bajo tu usuario.
                    </p>
                  </div>
                </div>
                <form onSubmit={handleCreate} className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={agentLabel}
                    onChange={(e) => setAgentLabel(e.target.value)}
                    placeholder="Nombre del agente (ej. Cursor, Codex)"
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
                <div className="space-y-2 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                      Permisos (mínimo privilegio)
                    </p>
                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setSelectedScopes([...READ_ONLY_SCOPES])}
                        className="cursor-pointer rounded-md border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        Solo lectura
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedScopes([...OPERATIVE_SCOPES])}
                        className="cursor-pointer rounded-md border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        Operativo
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedScopes([...ALL_MCP_SCOPES])}
                        className="cursor-pointer rounded-md border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        Completo
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {ALL_MCP_SCOPES.map((scope) => {
                      const active = selectedScopes.includes(scope);
                      return (
                        <button
                          key={scope}
                          type="button"
                          onClick={() => toggleScope(scope)}
                          aria-pressed={active}
                          className={`cursor-pointer rounded-full border px-2.5 py-1 text-[10.5px] font-semibold transition-colors ${
                            active
                              ? "border-[var(--ui-accent)]/50 bg-[var(--ui-accent-soft)] text-[var(--ui-accent-ink)]"
                              : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {SCOPE_LABELS[scope]}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                      Vencimiento automático:
                    </span>
                    {ALLOWED_EXPIRY_DAYS.map((days) => (
                      <button
                        key={days}
                        type="button"
                        onClick={() => setExpiresInDays(days)}
                        aria-pressed={expiresInDays === days}
                        className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10.5px] font-bold ${
                          expiresInDays === days
                            ? "border-[var(--ui-accent)]/50 bg-[var(--ui-accent-soft)] text-[var(--ui-accent-ink)]"
                            : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {days} días
                      </button>
                    ))}
                  </div>
                  <p className="text-[10px] text-[var(--text-muted)]">
                    * Acciones críticas (borrar recursos, crear clientes, archivar o cambiar miembros) requieren aprobación humana.
                  </p>
                </div>
              </div>

              <McpApprovalsPanel />

              {error && (
                <p className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700 dark:text-rose-300">
                  {error}
                </p>
              )}

              {freshToken && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="space-y-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 shadow-[0_12px_32px_-16px_rgba(16,185,129,0.4)]"
                >
                  <p className="flex items-center gap-1.5 text-[11.5px] font-bold text-emerald-700 dark:text-emerald-300">
                    <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
                    Token generado (visible una sola vez)
                  </p>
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
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                        Clave: <code className="font-mono text-[var(--text-primary)]">{serverKey}</code>
                      </span>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => void copyText("entry", entrySnippet)}
                          className="inline-flex cursor-pointer items-center gap-1 text-[10.5px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          title="Solo la entrada interna para pegar sin pisar otros MCPs"
                        >
                          {copiedId === "entry" ? <Check className="size-3 text-emerald-500" /> : <Copy className="size-3" />}
                          {copiedId === "entry" ? "Copiado" : "Solo entrada"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void copyText("json", snippetJson)}
                          className="inline-flex cursor-pointer items-center gap-1 text-[10.5px] font-bold text-[var(--ui-accent-ink)]"
                        >
                          {copiedId === "json" ? <Check className="size-3" /> : <Copy className="size-3" />}
                          {copiedId === "json" ? "Copiado" : "Copiar JSON"}
                        </button>
                      </div>
                    </div>
                    <pre className="centro-ia-well max-h-40 overflow-auto rounded-xl p-3 font-mono text-[10.5px] text-[var(--text-primary)]">
                      {snippetJson}
                    </pre>
                  </div>

                  {/* Instalación automática + rutas copiables según agente */}
                  <div className="space-y-2 rounded-xl border border-emerald-500/25 bg-[var(--bg-surface)]/70 p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-primary)]">
                        Instalar en tu agente
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        {MCP_INSTALL_TARGETS.map((target) => (
                          <button
                            key={target.id}
                            type="button"
                            onClick={() => setInstallTarget(target.id)}
                            className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                              installTarget === target.id
                                ? "border-[var(--ui-accent)]/50 bg-[var(--ui-accent-soft)] text-[var(--ui-accent-ink)]"
                                : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            }`}
                          >
                            {target.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Rutas copiables exactas del agente seleccionado */}
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-secondary)]">
                      <span className="font-bold">Ruta:</span>
                      <button
                        type="button"
                        onClick={() => void copyText("target-win-path", targetMeta.winPath)}
                        title="Copiar ruta de Windows"
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-canvas)]"
                      >
                        <span>{targetMeta.winPath}</span>
                        {copiedId === "target-win-path" ? (
                          <Check className="size-2.5 text-emerald-500" />
                        ) : (
                          <Copy className="size-2.5 opacity-60" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyText("target-unix-path", targetMeta.unixPath)}
                        title="Copiar ruta de macOS / Linux"
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-canvas)]"
                      >
                        <span>{targetMeta.unixPath}</span>
                        {copiedId === "target-unix-path" ? (
                          <Check className="size-2.5 text-emerald-500" />
                        ) : (
                          <Copy className="size-2.5 opacity-60" />
                        )}
                      </button>
                    </div>

                    {targetMeta.mode === "json-merge" ? (
                      <>
                        <label className="flex cursor-pointer items-center gap-2 text-[10.5px] text-[var(--text-secondary)]">
                          <input
                            type="checkbox"
                            checked={replaceLegacyKey}
                            onChange={(e) => setReplaceLegacyKey(e.target.checked)}
                            className="size-3.5 accent-emerald-600"
                          />
                          <span>
                            Actualizar también si todavía tenés guardada la conexión antigua (<code className="font-mono">companion-gest</code>)
                          </span>
                        </label>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void copyText("auto-win", autoWinCmd)}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                          >
                            {copiedId === "auto-win" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                            {copiedId === "auto-win" ? "Comando copiado" : "Instalar auto (Windows PS)"}
                          </button>
                          <button
                            type="button"
                            onClick={() => void copyText("auto-unix", autoUnixCmd)}
                            className="centro-ia-card inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold text-[var(--text-primary)]"
                          >
                            {copiedId === "auto-unix" ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
                            {copiedId === "auto-unix" ? "Comando copiado" : "Instalar auto (macOS/Linux)"}
                          </button>
                        </div>
                        <div className="space-y-1 text-[10.5px] leading-relaxed text-[var(--text-secondary)]">
                          <p>
                            Copiá el botón según tu computadora, pegalo en la consola (PowerShell o Terminal) y apretá <strong>Enter</strong>. Solo actualiza esta agencia{rotatedFromPrefix ? ` (reemplaza la llave ${rotatedFromPrefix})` : ""} sin borrar otras conexiones que ya tengas. Cuando termines, recargá tu asistente para empezar a usarlo.
                          </p>
                          <p className="text-[10px] text-[var(--text-muted)]">
                            <strong>Vencimiento automático:</strong> por seguridad, esta llave deja de funcionar sola pasados <strong>{expiresInDays} días</strong>. Cuando venza, volvé acá, tocá <strong>Renovar</strong> y repetí este mismo paso.
                          </p>
                        </div>
                      </>
                    ) : targetMeta.mode === "claude-cli" ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void copyText("claude-cli", claudeCliCmd)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                        >
                          {copiedId === "claude-cli" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                          {copiedId === "claude-cli" ? "Comando copiado" : "Copiar comando claude mcp add"}
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void copyText("codex-cli", codexCliCmd)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700"
                        >
                          {copiedId === "codex-cli" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                          {copiedId === "codex-cli" ? "Comando copiado" : "Copiar comando codex mcp add"}
                        </button>
                        <button
                          type="button"
                          onClick={() => void copyText("codex-toml", codexToml)}
                          className="centro-ia-card inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold text-[var(--text-primary)]"
                        >
                          {copiedId === "codex-toml" ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
                          {copiedId === "codex-toml" ? "TOML copiado" : "Copiar bloque TOML"}
                        </button>
                      </div>
                    )}
                  </div>
                </motion.div>
              )}

              {/* Tabla estructurada de tokens (estilo ProjectDetailView) */}
              <div className="space-y-2">
                <h3 className="flex items-center justify-between text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                  <span>Tokens registrados</span>
                  <span className="rounded-full bg-[var(--ui-accent-soft)] px-2 py-0.5 font-mono text-[10px] text-[var(--ui-accent-ink)]">
                    {keys.length}
                  </span>
                </h3>
                <div className="centro-ia-card overflow-x-auto rounded-2xl">
                  {loading ? (
                    <div className="flex items-center gap-2 p-4 text-xs text-[var(--text-muted)]">
                      <Loader2 className="size-4 animate-spin" /> Cargando tokens...
                    </div>
                  ) : keys.length === 0 ? (
                    <p className="p-5 text-center text-xs text-[var(--text-muted)]">
                      Todavía no creaste tokens MCP para tu usuario.
                    </p>
                  ) : (
                    <table className="w-full min-w-[440px] border-collapse text-left text-xs">
                      <thead className="border-b border-[var(--border-subtle)]/70 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                        <tr>
                          <th className="px-3.5 py-2.5 font-bold">Agente</th>
                          <th className="px-3 py-2.5 font-bold">Prefijo</th>
                          <th className="px-3 py-2.5 font-bold">Estado</th>
                          <th className="px-3 py-2.5 font-bold">Vence</th>
                          <th className="px-3 py-2.5 font-bold">Último uso</th>
                          <th className="px-3 py-2.5 text-right font-bold">Acción</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]/50">
                        {keys.map((k) => {
                          const active = k.enabled && !k.revoked_at;
                          const expired =
                            Boolean(k.expires_at) &&
                            nowMs > 0 &&
                            Date.parse(String(k.expires_at)) <= nowMs;
                          return (
                            <tr
                              key={k.id}
                              className={`transition-colors hover:bg-white/10 ${!active || expired ? "opacity-55" : ""}`}
                            >
                              <td className="px-3.5 py-2.5 font-bold text-[var(--text-primary)]">
                                {k.agent_label}
                              </td>
                              <td className="px-3 py-2.5 font-mono text-[10.5px] text-[var(--text-secondary)]">
                                {k.token_prefix}
                              </td>
                              <td className="px-3 py-2.5">
                                {(() => {
                                  const isConnected = active && !expired && Boolean(k.last_used_at);
                                  const isPending = active && !expired && !k.last_used_at;
                                  const label = expired
                                    ? "Vencido"
                                    : !active
                                      ? "Revocado"
                                      : isConnected
                                        ? "En uso"
                                        : "Sin conectar";
                                  const title = isPending
                                    ? "Token creado, todavía no se conectó ni se usó en ningún agente"
                                    : isConnected
                                      ? "Token verificado con uso registrado"
                                      : undefined;
                                  return (
                                    <span
                                      title={title}
                                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                        isConnected
                                          ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                                          : isPending
                                            ? "border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300"
                                            : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                                      }`}
                                    >
                                      <span
                                        className={`size-1.5 rounded-full ${
                                          isConnected
                                            ? "bg-emerald-500"
                                            : isPending
                                              ? "bg-amber-500"
                                              : "bg-[var(--text-muted)]"
                                        }`}
                                      />
                                      {label}
                                    </span>
                                  );
                                })()}
                              </td>
                              <td className="px-3 py-2.5 font-mono text-[10.5px] text-[var(--text-secondary)]">
                                {k.expires_at
                                  ? new Date(k.expires_at).toLocaleDateString("es-AR")
                                  : "—"}
                              </td>
                              <td className="px-3 py-2.5 font-mono text-[10.5px] text-[var(--text-secondary)]">
                                {k.last_used_at
                                  ? new Date(k.last_used_at).toLocaleDateString("es-AR")
                                  : "—"}
                              </td>
                              <td className="px-3 py-2.5 text-right">
                                {active ? (
                                  <div className="inline-flex items-center justify-end gap-1">
                                    <button
                                      type="button"
                                      disabled={rotatingId === k.id}
                                      onClick={() => void handleRotate(k.id)}
                                      title="Revocar este y generar uno nuevo con los mismos permisos"
                                      aria-label={`Renovar ${k.agent_label}`}
                                      className="inline-grid size-7 cursor-pointer place-items-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] transition-colors hover:border-[var(--ui-accent)]/50 hover:bg-[var(--ui-accent-soft)] hover:text-[var(--ui-accent-ink)] disabled:opacity-50"
                                    >
                                      {rotatingId === k.id ? (
                                        <Loader2 className="size-3.5 animate-spin" />
                                      ) : (
                                        <RefreshCw className="size-3.5" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => void handleRevoke(k.id)}
                                      aria-label={`Revocar ${k.agent_label}`}
                                      className="inline-grid size-7 cursor-pointer place-items-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] transition-colors hover:border-rose-500/40 hover:bg-rose-500/10 hover:text-rose-500"
                                    >
                                      <Trash2 className="size-3.5" />
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-[10px] text-[var(--text-muted)]">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>

              <McpSetupGuide mcpUrl={mcpUrl} token={freshToken} flavorId={flavorId} />
            </>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
