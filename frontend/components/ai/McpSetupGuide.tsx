"use client";

import React, { useState } from "react";
import { BookOpen, Check, ChevronDown, Copy } from "lucide-react";
import { edgeLightProps } from "@/components/ui/EdgeLight";

type ClientGuideId = "antigravity" | "cursor" | "claude-code" | "codex" | "other";

interface McpSetupGuideProps {
  mcpUrl: string;
  token?: string | null;
}

export function McpSetupGuide({ mcpUrl, token }: McpSetupGuideProps) {
  const [open, setOpen] = useState(false);
  const [client, setClient] = useState<ClientGuideId>("antigravity");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const safeToken = token || "cgm_<TU_TOKEN>";

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
    } catch {
      /* ignore */
    }
  };

  const jsonSnippet = JSON.stringify(
    {
      mcpServers: {
        "companion-gest": {
          url: mcpUrl,
          headers: { Authorization: `Bearer ${safeToken}` },
        },
      },
    },
    null,
    2,
  );

  const claudeCmd = `claude mcp add --transport http companion-gest "${mcpUrl}" --header "Authorization: Bearer ${safeToken}"`;
  const codexCmd = `codex mcp add companion-gest --url "${mcpUrl}" --bearer-token-env_var COMPANION_MCP_TOKEN`;
  const codexToml = `[mcp_servers.companion-gest]
url = "${mcpUrl}"
bearer_token_env_var = "COMPANION_MCP_TOKEN"

# Alternativa directa sin variable de entorno:
# [mcp_servers.companion-gest.http_headers]
# Authorization = "Bearer ${safeToken}"`;

  return (
    <div {...edgeLightProps<HTMLDivElement>()} className="ui-edge-light centro-ia-card overflow-hidden rounded-2xl">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-3 text-left text-xs font-extrabold text-[var(--text-primary)]"
      >
        <span className="flex items-center gap-2.5">
          <span className="ui-modal-icon-badge flex size-7 items-center justify-center rounded-lg">
            <BookOpen className="size-3.5" />
          </span>
          ¿Cómo conectarlo en tu agente?
        </span>
        <ChevronDown
          className={`size-4 text-[var(--text-muted)] transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="space-y-3 border-t border-[var(--border-subtle)] px-3.5 py-3.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
          <div className="centro-ia-tab-rail inline-flex flex-wrap gap-0.5 rounded-2xl p-1">
            {(
              [
                { id: "antigravity", label: "Antigravity" },
                { id: "cursor", label: "Cursor" },
                { id: "claude-code", label: "Claude Code" },
                { id: "codex", label: "Codex" },
                { id: "other", label: "Otros / Desktop" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setClient(item.id)}
                className={`cursor-pointer rounded-xl px-2.5 py-1 text-[10.5px] font-bold transition-colors ${
                  client === item.id
                    ? "bg-[var(--ui-accent-soft)] text-[var(--ui-accent-ink)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {client === "antigravity" && (
            <ol className="list-decimal space-y-1.5 pl-4">
              <li>
                Abrí{" "}
                <code className="centro-ia-well rounded px-1.5 py-0.5 font-mono text-[10px]">
                  %USERPROFILE%\.gemini\config\mcp_config.json
                </code>{" "}
                (macOS/Linux: <code className="font-mono text-[10px]">~/.gemini/config/mcp_config.json</code>).
              </li>
              <li>Pegá el bloque JSON dentro de <code className="font-mono">mcpServers</code> y guardá.</li>
              <li>
                Verificalo en <strong>Additional Options (…) → MCP Servers</strong>.
              </li>
            </ol>
          )}

          {client === "cursor" && (
            <ol className="list-decimal space-y-1.5 pl-4">
              <li>
                Abrí{" "}
                <code className="centro-ia-well rounded px-1.5 py-0.5 font-mono text-[10px]">
                  ~/.cursor/mcp.json
                </code>{" "}
                o <code className="font-mono text-[10px]">.cursor/mcp.json</code> en tu repo.
              </li>
              <li>Pegá el bloque JSON de abajo y guardá.</li>
              <li>Recargá MCP desde <strong>Settings → MCP</strong>.</li>
            </ol>
          )}

          {client === "claude-code" && (
            <div className="space-y-1.5">
              <p>Ejecutá este comando en tu terminal:</p>
              <div className="centro-ia-well flex items-start gap-2 rounded-xl p-2.5 font-mono text-[10px] text-[var(--text-primary)]">
                <code className="min-w-0 flex-1 break-all">{claudeCmd}</code>
                <button
                  type="button"
                  onClick={() => void copy("claude", claudeCmd)}
                  className="shrink-0 cursor-pointer text-[var(--ui-accent-ink)]"
                  title="Copiar comando"
                >
                  {copiedKey === "claude" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                </button>
              </div>
              <p className="text-[10.5px] text-[var(--text-muted)]">
                Verificá con <code className="font-mono">claude mcp list</code>.
              </p>
            </div>
          )}

          {client === "codex" && (
            <div className="space-y-2">
              <ol className="list-decimal space-y-1.5 pl-4">
                <li>
                  Abrí{" "}
                  <code className="centro-ia-well rounded px-1.5 py-0.5 font-mono text-[10px]">
                    %USERPROFILE%\.codex\config.toml
                  </code>{" "}
                  (macOS/Linux: <code className="font-mono text-[10px]">~/.codex/config.toml</code>).
                </li>
                <li>
                  Pegá el bloque TOML de abajo (recomendado: exportá{" "}
                  <code className="font-mono text-[10px]">COMPANION_MCP_TOKEN</code> con tu token).
                </li>
                <li>O registralo por CLI y reiniciá Codex:</li>
              </ol>
              <div className="centro-ia-well flex items-start gap-2 rounded-xl p-2.5 font-mono text-[10px] text-[var(--text-primary)]">
                <code className="min-w-0 flex-1 break-all">{codexCmd}</code>
                <button
                  type="button"
                  onClick={() => void copy("codex-cmd", codexCmd)}
                  className="shrink-0 cursor-pointer text-[var(--ui-accent-ink)]"
                  title="Copiar comando"
                >
                  {copiedKey === "codex-cmd" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                </button>
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                    Bloque TOML
                  </span>
                  <button
                    type="button"
                    onClick={() => void copy("codex-toml", codexToml)}
                    className="inline-flex cursor-pointer items-center gap-1 text-[10.5px] font-bold text-[var(--ui-accent-ink)]"
                  >
                    {copiedKey === "codex-toml" ? <Check className="size-3" /> : <Copy className="size-3" />}
                    {copiedKey === "codex-toml" ? "Copiado" : "Copiar TOML"}
                  </button>
                </div>
                <pre className="centro-ia-well max-h-40 overflow-auto rounded-xl p-2.5 font-mono text-[10px] text-[var(--text-primary)]">
                  {codexToml}
                </pre>
              </div>
            </div>
          )}

          {client === "other" && (
            <ol className="list-decimal space-y-1.5 pl-4">
              <li>Elegí transporte <strong>Streamable HTTP</strong> (no SSE legado).</li>
              <li>
                URL: <code className="break-all font-mono text-[10px]">{mcpUrl}</code>
              </li>
              <li>
                Header: <code className="font-mono text-[10px]">Authorization: Bearer {safeToken}</code>
              </li>
              <li>
                Si tu app solo acepta Stdio, usá <code className="font-mono text-[10px]">npx -y mcp-remote</code>.
              </li>
            </ol>
          )}

          {client !== "claude-code" && client !== "codex" && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                  Bloque JSON
                </span>
                <button
                  type="button"
                  onClick={() => void copy("guide-json", jsonSnippet)}
                  className="inline-flex cursor-pointer items-center gap-1 text-[10.5px] font-bold text-[var(--ui-accent-ink)]"
                >
                  {copiedKey === "guide-json" ? <Check className="size-3" /> : <Copy className="size-3" />}
                  {copiedKey === "guide-json" ? "Copiado" : "Copiar JSON"}
                </button>
              </div>
              <pre className="centro-ia-well max-h-36 overflow-auto rounded-xl p-2.5 font-mono text-[10px] text-[var(--text-primary)]">
                {jsonSnippet}
              </pre>
            </div>
          )}

          <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[10.5px] text-amber-800 dark:text-amber-200">
            <strong>Tip de seguridad:</strong> nunca subas tu token <code className="font-mono">cgm_...</code> a Git ni lo dejes visible en capturas. Si se expone, revocalo y generá uno nuevo.
          </p>
        </div>
      )}
    </div>
  );
}
