import { fetchNativeTool } from "@/lib/nativeFetch";

export type OpenLocalPathResult = {
  ok: boolean;
  copied: boolean;
  message: string;
};

const LOCAL_PATH_RE = /^(\\\\|\/\/|[A-Za-z]:[\\/]|~\/|\/)/;

export function looksLikeLocalPath(value: string): boolean {
  return LOCAL_PATH_RE.test(value.trim());
}

/** Abre la carpeta en el Explorador/Finder si la integración local está activa; si no, copia la ruta. */
export async function openLocalPath(targetPath: string): Promise<OpenLocalPathResult> {
  const trimmed = targetPath.trim();
  if (!trimmed) {
    return { ok: false, copied: false, message: "No hay ruta para abrir." };
  }
  try {
    const res = await fetchNativeTool("/api/open-path", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetPath: trimmed }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (data.ok) {
      return { ok: true, copied: false, message: "Abrimos la carpeta en tu equipo." };
    }
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(trimmed);
    }
    const hint =
      data.error === "Integración local deshabilitada"
        ? "Copiamos la ruta. Para abrir el Explorador desde el navegador, activá COMPANION_NATIVE_TOOLS en local."
        : (data.error ?? "No se pudo abrir desde el navegador.");
    return { ok: false, copied: true, message: `${hint} Ruta copiada.` };
  } catch {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(trimmed);
    }
    return { ok: false, copied: true, message: "Ruta copiada al portapapeles." };
  }
}