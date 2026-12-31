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

function psSingleQuote(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

function shSingleQuote(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

/**
 * Comando de 1 línea para Windows PowerShell que hace merge seguro de solo
 * `$cfg.mcpServers[$key]` sin pisar otros servidores ya configurados.
 */
export function buildPowerShellMergeCommand(
  targetPathExpr: string,
  mcpUrl: string,
  token: string,
  serverKey: string,
): string {
  const url = psSingleQuote(mcpUrl);
  const auth = psSingleQuote(`Bearer ${token}`);
  const key = psSingleQuote(serverKey);
  return [
    `$p=${targetPathExpr}`,
    `$d=Split-Path $p`,
    `if(!(Test-Path $d)){New-Item -ItemType Directory -Force -Path $d|Out-Null}`,
    `$c=if(Test-Path $p){Get-Content $p -Raw|ConvertFrom-Json}else{[pscustomobject]@{}}`,
    `if(-not $c.PSObject.Properties['mcpServers'] -or $null -eq $c.mcpServers){$c|Add-Member -NotePropertyName mcpServers -NotePropertyValue ([pscustomobject]@{}) -Force}`,
    `$e=[pscustomobject]@{url=${url};headers=[pscustomobject]@{Authorization=${auth}}}`,
    `$c.mcpServers|Add-Member -NotePropertyName ${key} -NotePropertyValue $e -Force`,
    `$c|ConvertTo-Json -Depth 10|Set-Content -Path $p -Encoding UTF8`,
    `Write-Host "OK: actualizado ${serverKey} en $p"`,
  ].join("; ");
}

/**
 * Comando de 1 línea para macOS/Linux (usa Node) que hace merge seguro de solo
 * `cfg.mcpServers[key]` sin pisar otros servidores ya configurados.
 */
export function buildBashNodeMergeCommand(
  targetRelativePath: string,
  mcpUrl: string,
  token: string,
  serverKey: string,
): string {
  const script = [
    `const fs=require('fs'),os=require('os'),p=require('path');`,
    `const f=p.join(os.homedir(),${JSON.stringify(targetRelativePath)});`,
    `fs.mkdirSync(p.dirname(f),{recursive:true});`,
    `const c=fs.existsSync(f)?JSON.parse(fs.readFileSync(f,'utf8')||'{}'):{};`,
    `c.mcpServers=c.mcpServers||{};`,
    `c.mcpServers[${JSON.stringify(serverKey)}]={url:${JSON.stringify(mcpUrl)},headers:{Authorization:${JSON.stringify(`Bearer ${token}`)}}};`,
    `fs.writeFileSync(f,JSON.stringify(c,null,2)+'\\n');`,
    `console.log('OK: actualizado',${JSON.stringify(serverKey)},'en',f);`,
  ].join("");
  return `node -e ${shSingleQuote(script)}`;
}
