import { NextRequest, NextResponse } from "next/server";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

/**
 * Abre una carpeta o archivo local en el Explorador de Windows o Finder de macOS
 * cuando la app corre localmente en el equipo del colaborador.
 */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { targetPath?: string };
    const rawPath = body.targetPath?.trim();
    if (!rawPath) {
      return NextResponse.json(
        { ok: false, error: "Ruta vacía" },
        { status: 400 }
      );
    }

    const normalized = path.normalize(rawPath);
    if (!existsSync(normalized)) {
      return NextResponse.json(
        { ok: false, error: "La ruta no existe en este equipo" },
        { status: 404 }
      );
    }

    const platform = process.platform;
    if (platform === "win32") {
      execFile("explorer.exe", [normalized]);
    } else if (platform === "darwin") {
      execFile("open", [normalized]);
    } else {
      execFile("xdg-open", [normalized]);
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { ok: false, error: "No se pudo abrir la ruta" },
      { status: 500 }
    );
  }
}
