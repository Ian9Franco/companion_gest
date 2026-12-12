import { NextRequest, NextResponse } from "next/server";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/**
 * Controlador nativo de reproducción multimedia del sistema operativo
 * (Spotify, YouTube en navegador, Apple Music, etc.).
 * En Windows usa WinRT GlobalSystemMediaTransportControls; en macOS AppleScript.
 */
async function runWinMediaScript(mode: "get" | "playpause" | "next" | "prev") {
  const actionBlock =
    mode === "get"
      ? `
      $props = $session.TryGetMediaPropertiesAsync().GetAwaiter().GetResult()
      $playback = $session.GetPlaybackInfo()
      @{
        active = $true
        title = $props.Title
        artist = $props.Artist
        source = $session.SourceAppUserModelId
        playing = ($playback.PlaybackStatus.ToString() -eq 'Playing')
      } | ConvertTo-Json -Compress
    `
      : mode === "playpause"
      ? `$null = $session.TryTogglePlayPauseAsync().GetAwaiter().GetResult(); '{"ok":true}'`
      : mode === "next"
      ? `$null = $session.TrySkipNextAsync().GetAwaiter().GetResult(); '{"ok":true}'`
      : `$null = $session.TrySkipPreviousAsync().GetAwaiter().GetResult(); '{"ok":true}'`;

  const ps = `
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
    $mgr = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]::RequestAsync().GetAwaiter().GetResult()
    $session = $mgr.GetCurrentSession()
    if (-not $session) { '{"active":false}' ; exit 0 }
    ${actionBlock}
  `;

  const { stdout } = await execFileAsync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", ps],
    { timeout: 3500 }
  );
  return JSON.parse(stdout.trim() || '{"active":false}');
}

export async function GET() {
  if (process.platform === "win32") {
    try {
      const data = await runWinMediaScript("get");
      return NextResponse.json(data);
    } catch {
      return NextResponse.json({ active: false });
    }
  }
  return NextResponse.json({ active: false });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: "playpause" | "next" | "prev";
    };
    const action = body.action;
    if (!action) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    if (process.platform === "win32") {
      const data = await runWinMediaScript(action);
      return NextResponse.json(data);
    }
    return NextResponse.json({ ok: false });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
