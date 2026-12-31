"use client";

import React, { useState } from "react";
import { BookOpen, Check, ChevronDown, Copy } from "lucide-react";

type ClientGuideId = "antigravity" | "cursor" | "claude-code" | "other";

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

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/40 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-bold text-[var(--text-primary)] hover:bg-[var(--bg-canvas)]/50"
      >
        <span className="flex items-center gap-2">
          <BookOpen className="size-3.5 text-[var(--ui-accent-ink)]" />
          ¿Cómo conectarlo en tu agente?
        </span>
        <ChevronDown
          className={`size-4 text-[var(--text-muted)] transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="space-y-3 border-t border-[var(--border-subtle)] px-3.5 py-3 text-[11px] leading-relaxed text-[var(--text-secondary)]">
          <div className="flex flex-wrap gap-1">
            {(
              [
                { id: "antigravity", label: "Antigravity" },
                { id: "cursor", label: "Cursor" },
                { id: "claude-code", label: "Claude Code" },
                { id: "other", label: "Otros / Desktop" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setClient(item.id)}
                className={`cursor-pointer rounded-lg border px-2 py-1 text-[10.5px] font-bold transition-colors ${
                  client === item.id
                    ? "border-transparent bg-[var(--ui-accent-soft)] text-[var(--ui-accent-ink)]"
                    : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {client === "antigravity" && (
            <ol className="list-decimal space-y-1.5 pl-4">
              <li>
                Abrí tu archivo global{" "}
                <code className="rounded bg-black/5 px-1 font-mono text-[10.5px] dark:bg-white/10">
                  ~/.gemini/config/mcp_config.json
                </code>{" "}
                (en Windows:{" "}
                <code className="rounded bg-black/5 px-1 font-mono text-[10.5px] dark:bg-white/10">
                  %USERPROFILE%\.gemini\config\mcp_config.json
                </code>
                ).
              </li>
              <li>Pegá el bloque JSON dentro de <code className="font-mono">mcpServers</code> y guardá.</li>
              <li>
                Verificalo en <strong>Opciones (…) → MCP Servers</strong> y reiniciá la conversación si hace falta.
              </li>
            </ol>
          )}

          {client === "cursor" && (
            <ol className="list-decimal space-y-1.5 pl-4">
              <li>
                Abrí <code className="rounded bg-black/5 px-1 font-mono text-[10.5px] dark:bg-white/10">~/.cursor/mcp.json</code>{" "}
                (global) o{" "}
                <code className="rounded bg-black/5 px-1 font-mono text-[10.5px] dark:bg-white/10">.cursor/mcp.json</code>{" "}
                en tu repo.
              </li>
              <li>Pegá el bloque JSON de abajo y guardá.</li>
              <li>Recargá MCP desde <strong>Settings → MCP</strong>.</li>
            </ol>
          )}

          {client === "claude-code" && (
            <div className="space-y-1.5">
              <p>Ejecutá este comando en tu terminal:</p>
              <div className="flex items-start gap-2 rounded-xl bg-black/10 p-2 font-mono text-[10px] dark:bg-white/10">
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
                Luego verificá con <code className="font-mono">claude mcp list</code>.
              </p>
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
                Si tu app solo acepta Stdio, usá un puente como{" "}
                <code className="font-mono text-[10px]">npx -y mcp-remote</code> apuntando a la URL y el header.
              </li>
            </ol>
          )}

          {client !== "claude-code" && (
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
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
              <pre className="max-h-36 overflow-auto rounded-xl bg-black/10 p-2 font-mono text-[10px] dark:bg-white/10">
                {jsonSnippet}
              </pre>
            </div>
          )}

          <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[10.5px] text-amber-800 dark:text-amber-200">
            <strong>Tip:</strong> Nunca compartas tu token <code className="font-mono">cgm_...</code> ni lo subas a Git. Si quedó visible en una captura, revocalo y generá uno nuevo.
          </p>
        </div>
      )}
    </div>
  );
}
