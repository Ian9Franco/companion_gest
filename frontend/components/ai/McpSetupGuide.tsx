"use client";

import React, { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import {
  buildBashNodeMergeCommand,
  buildMcpConfigJson,
  buildMcpEntrySnippet,
  buildMcpServerKey,
  buildPowerShellMergeCommand,
} from "@/lib/mcp/configSnippets";
import {
  LiquidAccordion,
  type LiquidAccordionItem,
} from "@/components/ui/liquid-glass-accordion";

interface McpSetupGuideProps {
  mcpUrl: string;
  token?: string | null;
  flavorId?: string | null;
}

function useSurfaceTone(): "light" | "dark" {
  const [tone, setTone] = useState<"light" | "dark">("dark");

  useEffect(() => {
    const read = () => {
      const theme = document.documentElement.dataset.theme;
      setTone(theme === "night" ? "dark" : "light");
    };
    read();
    const obs = new MutationObserver(read);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => obs.disconnect();
  }, []);

  return tone;
}

export function McpSetupGuide({ mcpUrl, token, flavorId }: McpSetupGuideProps) {
  const tone = useSurfaceTone();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const safeToken = token || "cgm_<TU_TOKEN>";
  const serverKey = buildMcpServerKey(flavorId);

  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
    } catch {
      /* ignore */
    }
  };

  const jsonSnippet = buildMcpConfigJson(mcpUrl, safeToken, serverKey);
  const entrySnippet = buildMcpEntrySnippet(mcpUrl, safeToken, serverKey);

  const agWinCmd = buildPowerShellMergeCommand(
    '"$env:USERPROFILE\\.gemini\\config\\mcp_config.json"',
    mcpUrl,
    safeToken,
    serverKey,
  );
  const agUnixCmd = buildBashNodeMergeCommand(
    ".gemini/config/mcp_config.json",
    mcpUrl,
    safeToken,
    serverKey,
  );
  const curWinCmd = buildPowerShellMergeCommand(
    '"$env:USERPROFILE\\.cursor\\mcp.json"',
    mcpUrl,
    safeToken,
    serverKey,
  );
  const curUnixCmd = buildBashNodeMergeCommand(
    ".cursor/mcp.json",
    mcpUrl,
    safeToken,
    serverKey,
  );

  const claudeCmd = `claude mcp add --transport http ${serverKey} "${mcpUrl}" --header "Authorization: Bearer ${safeToken}"`;
  const codexCmd = `codex mcp add ${serverKey} --url "${mcpUrl}" --bearer-token-env_var COMPANION_MCP_TOKEN`;
  const codexToml = `[mcp_servers.${serverKey}]
url = "${mcpUrl}"
bearer_token_env_var = "COMPANION_MCP_TOKEN"

# Alternativa directa sin variable de entorno:
# [mcp_servers.${serverKey}.http_headers]
# Authorization = "Bearer ${safeToken}"`;

  const renderInstallButtons = (prefix: string, winCmd: string, unixCmd: string) => (
    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() => void copy(`${prefix}-win`, winCmd)}
        className="centro-ia-card inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10.5px] font-bold hover:opacity-90"
        title="Actualiza solo esta clave sin pisar tus otros MCPs"
      >
        {copiedKey === `${prefix}-win` ? (
          <Check className="size-3 text-emerald-500" />
        ) : (
          <Copy className="size-3" />
        )}
        {copiedKey === `${prefix}-win` ? "Copiado" : "Instalar auto (Windows PS)"}
      </button>
      <button
        type="button"
        onClick={() => void copy(`${prefix}-unix`, unixCmd)}
        className="centro-ia-card inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[10.5px] font-bold hover:opacity-90"
        title="Actualiza solo esta clave sin pisar tus otros MCPs"
      >
        {copiedKey === `${prefix}-unix` ? (
          <Check className="size-3 text-emerald-500" />
        ) : (
          <Copy className="size-3" />
        )}
        {copiedKey === `${prefix}-unix` ? "Copiado" : "Instalar auto (macOS/Linux)"}
      </button>
    </div>
  );

  const renderJsonBlock = (copyId: string) => (
    <div className="mt-2.5 space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-70">
          Clave: <code className="font-mono">{serverKey}</code>
        </span>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => void copy(`${copyId}-entry`, entrySnippet)}
            className="inline-flex cursor-pointer items-center gap-1 text-[10.5px] font-bold opacity-80 hover:opacity-100"
            title="Solo la entrada interna para no pisar otros MCPs"
          >
            {copiedKey === `${copyId}-entry` ? <Check className="size-3" /> : <Copy className="size-3" />}
            {copiedKey === `${copyId}-entry` ? "Copiado" : "Solo entrada"}
          </button>
          <button
            type="button"
            onClick={() => void copy(copyId, jsonSnippet)}
            className="inline-flex cursor-pointer items-center gap-1 text-[10.5px] font-bold hover:opacity-80"
          >
            {copiedKey === copyId ? <Check className="size-3" /> : <Copy className="size-3" />}
            {copiedKey === copyId ? "Copiado" : "Copiar JSON"}
          </button>
        </div>
      </div>
      <pre className="centro-ia-well max-h-36 overflow-auto rounded-xl p-2.5 font-mono text-[10px]">
        {jsonSnippet}
      </pre>
    </div>
  );

  const renderCopyPath = (copyId: string, pathText: string) => (
    <button
      type="button"
      onClick={() => void copy(copyId, pathText)}
      title="Clic para copiar la ruta"
      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-current/15 bg-current/5 px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors hover:bg-current/10"
    >
      <span>{pathText}</span>
      {copiedKey === copyId ? (
        <Check className="size-2.5 shrink-0 text-emerald-500" />
      ) : (
        <Copy className="size-2.5 shrink-0 opacity-60" />
      )}
    </button>
  );

  const items: LiquidAccordionItem[] = [
    {
      id: "antigravity",
      question: "Antigravity · mcp_config.json",
      answer: (
        <div>
          <ol className="list-decimal space-y-1 pl-4">
            <li>
              Abrí {renderCopyPath("ag-win", "%USERPROFILE%\\.gemini\\config\\mcp_config.json")}{" "}
              (macOS/Linux: {renderCopyPath("ag-unix", "~/.gemini/config/mcp_config.json")}).
            </li>
            <li>
              Pegá el bloque dentro de <code className="font-mono">mcpServers</code> y guardá. Podés sumar varios flavors en el mismo archivo usando nombres distintos (ej. <code className="font-mono text-[10px]">companion-agencia-1</code>).
            </li>
            <li>Verificalo en <strong>Additional Options (…) → MCP Servers</strong>.</li>
          </ol>
          {renderInstallButtons("ag-inst", agWinCmd, agUnixCmd)}
          {renderJsonBlock("ag-json")}
        </div>
      ),
    },
    {
      id: "cursor",
      question: "Cursor · mcp.json",
      answer: (
        <div>
          <ol className="list-decimal space-y-1 pl-4">
            <li>
              Abrí {renderCopyPath("cur-global", "~/.cursor/mcp.json")} (config global — nunca dentro del repo git).
            </li>
            <li>Pegá el bloque JSON y recargá desde <strong>Settings → MCP</strong>.</li>
          </ol>
          {renderInstallButtons("cur-inst", curWinCmd, curUnixCmd)}
          {renderJsonBlock("cur-json")}
        </div>
      ),
    },
    {
      id: "claude-code",
      question: "Claude Code · CLI",
      answer: (
        <div className="space-y-2">
          <p>Ejecutá este comando en tu terminal y verificá con <code className="font-mono">claude mcp list</code>:</p>
          <div className="centro-ia-well flex items-start gap-2 rounded-xl p-2.5 font-mono text-[10px]">
            <code className="min-w-0 flex-1 break-all">{claudeCmd}</code>
            <button
              type="button"
              onClick={() => void copy("claude", claudeCmd)}
              className="shrink-0 cursor-pointer hover:opacity-80"
              title="Copiar comando"
            >
              {copiedKey === "claude" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            </button>
          </div>
        </div>
      ),
    },
    {
      id: "codex",
      question: "OpenAI Codex · config.toml / CLI",
      answer: (
        <div className="space-y-2">
          <ol className="list-decimal space-y-1 pl-4">
            <li>
              Abrí {renderCopyPath("codex-win", "%USERPROFILE%\\.codex\\config.toml")}{" "}
              (macOS/Linux: {renderCopyPath("codex-unix", "~/.codex/config.toml")}).
            </li>
            <li>Exportá <code className="font-mono text-[10.5px]">COMPANION_MCP_TOKEN</code> o usá <code className="font-mono text-[10.5px]">http_headers</code>.</li>
          </ol>
          <div className="centro-ia-well flex items-start gap-2 rounded-xl p-2.5 font-mono text-[10px]">
            <code className="min-w-0 flex-1 break-all">{codexCmd}</code>
            <button
              type="button"
              onClick={() => void copy("codex-cmd", codexCmd)}
              className="shrink-0 cursor-pointer hover:opacity-80"
              title="Copiar comando"
            >
              {copiedKey === "codex-cmd" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            </button>
          </div>
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-extrabold uppercase tracking-wider opacity-70">Bloque TOML</span>
              <button
                type="button"
                onClick={() => void copy("codex-toml", codexToml)}
                className="inline-flex cursor-pointer items-center gap-1 text-[10.5px] font-bold hover:opacity-80"
              >
                {copiedKey === "codex-toml" ? <Check className="size-3" /> : <Copy className="size-3" />}
                {copiedKey === "codex-toml" ? "Copiado" : "Copiar TOML"}
              </button>
            </div>
            <pre className="centro-ia-well max-h-36 overflow-auto rounded-xl p-2.5 font-mono text-[10px]">
              {codexToml}
            </pre>
          </div>
        </div>
      ),
    },
    {
      id: "other",
      question: "Otros clientes / Streamable HTTP",
      answer: (
        <ol className="list-decimal space-y-1 pl-4">
          <li>Transporte: <strong>Streamable HTTP</strong> (no SSE legado).</li>
          <li>URL: <code className="break-all font-mono text-[10px]">{mcpUrl}</code></li>
          <li>Header: <code className="font-mono text-[10px]">Authorization: Bearer {safeToken}</code></li>
          <li>Si solo soporta Stdio, usá <code className="font-mono text-[10px]">npx -y mcp-remote</code>.</li>
        </ol>
      ),
    },
  ];

  return (
    <div className="space-y-2">
      <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
        ¿Cómo conectarlo en tu agente?
      </p>
      <LiquidAccordion
        items={items}
        defaultOpen={null}
        tone={tone}
        headingLevel={4}
        style={{ maxWidth: "none" }}
      />
      <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[10.5px] text-amber-800 dark:text-amber-200">
        <strong>Seguridad e higiene local:</strong> guardá los tokens siempre en el config global del usuario o en variables de entorno (<code className="font-mono">COMPANION_MCP_TOKEN</code>) — <strong>nunca</strong> en archivos dentro de un repo ni en capturas. Si se expone, revocalo o usá <strong>Renovar</strong>.
      </p>
    </div>
  );
}
