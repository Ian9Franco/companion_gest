import { NextRequest, NextResponse } from "next/server";
import { execFile } from "node:child_process";
import { realpath, stat } from "node:fs/promises";
import path from "node:path";
import { canAccessNativeTools } from "@/lib/nativeAccess";

export async function POST(request: NextRequest) {
  if (!await canAccessNativeTools(request)) {
    return NextResponse.json({ ok: false, error: "Integración local deshabilitada" }, { status: 403 });
  }
  try {
    const body = await request.json();
    const target = typeof body?.targetPath === "string" ? body.targetPath.trim() : "";
    const roots = (process.env.COMPANION_NATIVE_ROOTS ?? "").split(path.delimiter).map((root) => root.trim());
    const isLocalAbsolute = (value: string) => path.isAbsolute(value)
      && (process.platform !== "win32" || /^[A-Za-z]:[\\/]/.test(value));
    if (!isLocalAbsolute(target)) {
      return NextResponse.json({ ok: false, error: "Se necesita una ruta absoluta local" }, { status: 400 });
    }
    // Check containment before accessing the supplied path, then check again after resolving links.
    const contains = (root: string, candidate: string) => {
      const relative = path.relative(root, candidate);
      return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
    };
    const matchingRoots = roots.filter((root) => isLocalAbsolute(root) && contains(root, target));
    if (matchingRoots.length === 0) {
      return NextResponse.json({ ok: false, error: "Ruta fuera de las carpetas autorizadas" }, { status: 403 });
    }
    const rootPaths = await Promise.all(matchingRoots.map((root) => realpath(root).catch(() => null)));
    const resolved = await realpath(target);
    if (!isLocalAbsolute(resolved) || !rootPaths.some((root) => root && contains(root, resolved))) {
      return NextResponse.json({ ok: false, error: "Ruta fuera de las carpetas autorizadas" }, { status: 403 });
    }
    // A resource that points to a file opens its containing folder in the file manager.
    const directory = (await stat(resolved)).isDirectory() ? resolved : path.dirname(resolved);
    if (!rootPaths.some((root) => root && contains(root, directory))) {
      return NextResponse.json({ ok: false, error: "Carpeta fuera de las rutas autorizadas" }, { status: 403 });
    }
    const command = process.platform === "win32" ? "explorer.exe"
      : process.platform === "darwin" ? "open" : "xdg-open";
    await new Promise<void>((resolve, reject) => {
      const child = execFile(command, [directory], { windowsHide: true });
      child.once("spawn", resolve);
      child.once("error", reject);
      child.unref();
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "No se pudo abrir la carpeta" }, { status: 400 });
  }
}
