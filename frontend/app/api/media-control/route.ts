import { NextRequest, NextResponse } from "next/server";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { canAccessNativeTools } from "@/lib/nativeAccess";

const execFileAsync = promisify(execFile);

/**
 * Controlador nativo de música (Spotify, YouTube en navegador, sistema operativo).
 * - GET: lee la sesión multimedia vía WinRT o título de ventana de Spotify / YouTube.
 * - POST: envía teclas multimedia nativas (VK_MEDIA_PLAY_PAUSE / NEXT / PREV) vía user32.dll.
 */
const PS_GET_MEDIA = `
$ErrorActionPreference = 'SilentlyContinue'
$sp = Get-Process Spotify | Where-Object { $_.MainWindowTitle } | Select-Object -First 1
if ($sp -and $sp.MainWindowTitle -and $sp.MainWindowTitle -notmatch '^Spotify') {
  $parts = $sp.MainWindowTitle -split ' - ', 2
  $artist = if ($parts.Count -ge 2) { $parts[0] } else { 'Spotify' }
  $title = if ($parts.Count -ge 2) { $parts[1] } else { $sp.MainWindowTitle }
  @{ active = $true; title = $title; artist = $artist; source = 'Spotify'; playing = $true } | ConvertTo-Json -Compress
  exit 0
}
$yt = Get-Process chrome,msedge,brave,firefox | Where-Object { $_.MainWindowTitle -match 'YouTube' } | Select-Object -First 1
if ($yt) {
  $clean = ($yt.MainWindowTitle -replace ' - YouTube.*$', '')
  @{ active = $true; title = $clean; artist = 'YouTube'; source = $yt.ProcessName; playing = $true } | ConvertTo-Json -Compress
  exit 0
}
if ($sp) {
  @{ active = $true; title = 'Spotify en pausa'; artist = 'Pulsa Play'; source = 'Spotify'; playing = $false } | ConvertTo-Json -Compress
  exit 0
}
'{"active":false}'
`;

function buildKeyScript(vkHex: string) {
  return `
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class MediaKeys {
  [DllImport("user32.dll")]
  public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
}
"@
[MediaKeys]::keybd_event(${vkHex}, 0, 0, [UIntPtr]::Zero)
[MediaKeys]::keybd_event(${vkHex}, 0, 2, [UIntPtr]::Zero)
'{"ok":true}'
`;
}

export async function GET(req: NextRequest) {
  if (!await canAccessNativeTools(req)) return NextResponse.json({ active: false }, { status: 403 });
  if (process.platform !== "win32") {
    return NextResponse.json({ active: false });
  }
  try {
    const encoded = Buffer.from(PS_GET_MEDIA, "utf16le").toString("base64");
    const { stdout } = await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
      { timeout: 4000 }
    );
    return NextResponse.json(JSON.parse(stdout.trim() || '{"active":false}'));
  } catch {
    return NextResponse.json({ active: false });
  }
}

export async function POST(req: NextRequest) {
  if (!await canAccessNativeTools(req)) return NextResponse.json({ ok: false }, { status: 403 });
  if (process.platform !== "win32") {
    return NextResponse.json({ ok: false });
  }
  try {
    const body = (await req.json()) as {
      action?: "playpause" | "next" | "prev";
    };
    const vkMap = {
      playpause: "0xB3",
      next: "0xB0",
      prev: "0xB1",
    } as const;
    const vk = body.action && Object.hasOwn(vkMap, body.action) ? vkMap[body.action] : undefined;
    if (!vk) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    const encoded = Buffer.from(buildKeyScript(vk), "utf16le").toString(
      "base64"
    );
    await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
      { timeout: 4000 }
    );
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
