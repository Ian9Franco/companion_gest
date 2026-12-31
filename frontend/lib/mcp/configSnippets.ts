export type McpInstallTargetId = "antigravity" | "cursor" | "claude-code" | "codex";

export interface McpInstallTargetMeta {
  id: McpInstallTargetId;
  label: string;
  winPath: string;
  unixPath: string;
  winPsPathExpr: string;
  unixRelativePath: string;
  mode: "json-merge" | "claude-cli" | "codex-cli";
}

export const MCP_INSTALL_TARGETS: McpInstallTargetMeta[] = [
  {
    id: "antigravity",
    label: "Antigravity",
    winPath: "%USERPROFILE%\\.gemini\\config\\mcp_config.json",
    unixPath: "~/.gemini/config/mcp_config.json",
    winPsPathExpr: '"$env:USERPROFILE\\.gemini\\config\\mcp_config.json"',
    unixRelativePath: ".gemini/config/mcp_config.json",
    mode: "json-merge",
  },
  {
    id: "cursor",
    label: "Cursor",
    winPath: "%USERPROFILE%\\.cursor\\mcp.json",
    unixPath: "~/.cursor/mcp.json",
    winPsPathExpr: '"$env:USERPROFILE\\.cursor\\mcp.json"',
    unixRelativePath: ".cursor/mcp.json",
    mode: "json-merge",
  },
  {
    id: "claude-code",
    label: "Claude Code",
    winPath: "%USERPROFILE%\\.claude.json",
    unixPath: "~/.claude.json",
    winPsPathExpr: '"$env:USERPROFILE\\.claude.json"',
    unixRelativePath: ".claude.json",
    mode: "claude-cli",
  },
  {
    id: "codex",
    label: "Codex",
    winPath: "%USERPROFILE%\\.codex\\config.toml",
    unixPath: "~/.codex/config.toml",
    winPsPathExpr: '"$env:USERPROFILE\\.codex\\config.toml"',
    unixRelativePath: ".codex/config.toml",
    mode: "codex-cli",
  },
];

export function detectMcpInstallTarget(agentLabel?: string | null): McpInstallTargetId {
  const s = (agentLabel ?? "").toLowerCase();
  if (s.includes("cursor")) return "cursor";
  if (s.includes("claude")) return "claude-code";
  if (s.includes("codex") || s.includes("openai")) return "codex";
  return "antigravity";
}

export function buildMcpServerKey(flavorId?: string | null): string {
  const clean = (flavorId ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return clean ? `companion-${clean}` : "companion-gest";
}

export function buildMcpConfigJson(
  mcpUrl: string,
  token: string,
  serverKey: string,
): string {
  return JSON.stringify(
    {
      mcpServers: {
        [serverKey]: {
          url: mcpUrl,
          headers: { Authorization: `Bearer ${token}` },
        },
      },
    },
    null,
    2,
  );
}

/**
 * Devuelve solo la entrada interna (`"companion-<flavor>": { ... }`)
 * para pegarla dentro de un `mcpServers` existente sin pisar otros MCPs.
 */
export function buildMcpEntrySnippet(
  mcpUrl: string,
  token: string,
  serverKey: string,
): string {
  return JSON.stringify(
    {
      [serverKey]: {
        url: mcpUrl,
        headers: { Authorization: `Bearer ${token}` },
      },
    },
    null,
    2,
  )
    .slice(1, -1)
    .trim();
}

export interface MergeCommandOptions {
  /** Prefijo del token viejo (ej. `cgm_2MAnWt…`) para detectar y reemplazar esa entrada exacta al rotar. */
  replacePrefix?: string | null;
  /** Si true, reemplaza la clave legacy `companion-gest` cuando apunta exactamente a `mcpUrl`. */
  replaceLegacyKey?: boolean;
}

function cleanPrefix(raw?: string | null): string {
  return (raw ?? "").replace(/…$/, "").trim();
}

function psSingleQuote(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function shSingleQuote(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

/**
 * Comando de 1 línea para Windows PowerShell que:
 * - Lee el JSON existente (UTF-8 sin BOM) o crea uno nuevo.
 * - Si se rota un token, detecta y reemplaza la entrada cuya Authorization coincide con `replacePrefix`.
 * - Si `replaceLegacyKey` está activo, elimina la clave vieja `companion-gest` solo si apunta a `mcpUrl`.
 * - Inserta/actualiza únicamente `serverKey` y conserva intactos todos los demás MCPs.
 */
export function buildPowerShellMergeCommand(
  targetPathExpr: string,
  mcpUrl: string,
  token: string,
  serverKey: string,
  options: MergeCommandOptions = {},
): string {
  const url = psSingleQuote(mcpUrl);
  const auth = psSingleQuote(`Bearer ${token}`);
  const key = psSingleQuote(serverKey);
  const prefix = cleanPrefix(options.replacePrefix);
  const parts = [
    `$p=${targetPathExpr}`,
    `$d=Split-Path $p`,
    `if(!(Test-Path $d)){New-Item -ItemType Directory -Force -Path $d|Out-Null}`,
    `$c=if(Test-Path $p){$raw=Get-Content $p -Raw;if($raw.Trim()){$raw|ConvertFrom-Json}else{[pscustomobject]@{}}}else{[pscustomobject]@{}}`,
    `if(-not $c.PSObject.Properties['mcpServers'] -or $null -eq $c.mcpServers){$c|Add-Member -NotePropertyName mcpServers -NotePropertyValue ([pscustomobject]@{}) -Force}`,
    `$s=$c.mcpServers`,
    `$action=if($s.PSObject.Properties[${key}]){'actualizó'}else{'agregó'}`,
  ];

  if (prefix) {
    const pLit = psSingleQuote(`Bearer ${prefix}`);
    parts.push(
      `foreach($prop in @($s.PSObject.Properties)){if($prop.Name -ne ${key} -and $prop.Value.url -eq ${url} -and "$($prop.Value.headers.Authorization)".StartsWith(${pLit})){$s.PSObject.Properties.Remove($prop.Name);$action='reemplazó la llave anterior por'}}`,
    );
  }
  if (options.replaceLegacyKey) {
    parts.push(
      `if(${key} -ne 'companion-gest' -and $s.PSObject.Properties['companion-gest'] -and $s.'companion-gest'.url -eq ${url}){$s.PSObject.Properties.Remove('companion-gest');$action='migró la conexión antigua a'}`,
    );
  }

  parts.push(
    `$e=[pscustomobject]@{url=${url};headers=[pscustomobject]@{Authorization=${auth}}}`,
    `$s|Add-Member -NotePropertyName ${key} -NotePropertyValue $e -Force`,
    `$json=$c|ConvertTo-Json -Depth 10`,
    `[System.IO.File]::WriteAllText($p,$json,[System.Text.UTF8Encoding]::new($false))`,
    `$others=@($s.PSObject.Properties.Name|Where-Object{$_ -ne ${key}})-join ', '`,
    `Write-Host ""; Write-Host "Listo! Se $action tu conexión '${serverKey}'." -ForegroundColor Green; Write-Host "Tus otras conexiones no se tocaron: $(if($others){$others}else{'no había otras cargadas'})." ; Write-Host "Archivo guardado: $p"; Write-Host "Siguiente paso: reiniciá o recargá tu asistente para que tome el cambio." -ForegroundColor Cyan`,
  );

  return parts.join("; ");
}

/**
 * Comando de 1 línea para macOS/Linux (usa Node) con la misma lógica de merge seguro.
 */
export function buildBashNodeMergeCommand(
  targetRelativePath: string,
  mcpUrl: string,
  token: string,
  serverKey: string,
  options: MergeCommandOptions = {},
): string {
  const prefix = cleanPrefix(options.replacePrefix);
  const parts = [
    `const fs=require('fs'),os=require('os'),p=require('path');`,
    `const f=p.join(os.homedir(),${JSON.stringify(targetRelativePath)});`,
    `fs.mkdirSync(p.dirname(f),{recursive:true});`,
    `const raw=fs.existsSync(f)?fs.readFileSync(f,'utf8').trim():'';`,
    `const c=raw?JSON.parse(raw):{};`,
    `const s=(c.mcpServers=c.mcpServers||{});`,
    `let a=s[${JSON.stringify(serverKey)}]?'actualizó':'agregó';`,
  ];

  if (prefix) {
    parts.push(
      `for(const k of Object.keys(s)){const v=s[k];if(k!==${JSON.stringify(serverKey)}&&v&&v.url===${JSON.stringify(mcpUrl)}&&String(v.headers&&v.headers.Authorization||'').startsWith(${JSON.stringify(`Bearer ${prefix}`)})){delete s[k];a='reemplazó la llave anterior por';}}`,
    );
  }
  if (options.replaceLegacyKey) {
    parts.push(
      `if(${JSON.stringify(serverKey)}!=='companion-gest'&&s['companion-gest']&&s['companion-gest'].url===${JSON.stringify(mcpUrl)}){delete s['companion-gest'];a='migró la conexión antigua a';}`,
    );
  }

  parts.push(
    `s[${JSON.stringify(serverKey)}]={url:${JSON.stringify(mcpUrl)},headers:{Authorization:${JSON.stringify(`Bearer ${token}`)}}};`,
    `fs.writeFileSync(f,JSON.stringify(c,null,2)+'\\n');`,
    `const others=Object.keys(s).filter(k=>k!==${JSON.stringify(serverKey)}).join(', ')||'no había otras cargadas';`,
    `console.log('\\nListo! Se',a,'tu conexión',${JSON.stringify(`'${serverKey}'`)}+'.');`,
    `console.log('Tus otras conexiones no se tocaron:',others+'.');`,
    `console.log('Archivo guardado:',f);`,
    `console.log('Siguiente paso: reiniciá o recargá tu asistente para que tome el cambio.');`,
  );

  return `node -e ${shSingleQuote(parts.join(""))}`;
}
