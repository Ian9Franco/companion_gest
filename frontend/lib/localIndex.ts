/**
 * Local Index (IndexedDB / localStorage):
 * Almacena capturas de pantalla, rutas de carpetas locales y archivos pesados
 * en el dispositivo sin saturar la base de datos de Supabase.
 */

export interface LocalClientAsset {
  id: string;
  clientId: string;
  kind: "screenshot" | "folder_path" | "link";
  label: string;
  value: string; // Ruta local, URL o DataURL de imagen
  createdAt: string;
}

const LOCAL_INDEX_KEY = "companion_local_asset_index_v1";

export function readLocalAssets(clientId: string): LocalClientAsset[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_INDEX_KEY);
    if (!raw) return [];
    const all = JSON.parse(raw) as LocalClientAsset[];
    return Array.isArray(all)
      ? all.filter((item) => item.clientId === clientId)
      : [];
  } catch {
    return [];
  }
}

export function saveLocalAsset(asset: Omit<LocalClientAsset, "id" | "createdAt">): LocalClientAsset {
  const entry: LocalClientAsset = {
    ...asset,
    id: `loc_${Date.now()}`,
    createdAt: new Date().toLocaleString("es-AR"),
  };
  if (typeof window !== "undefined") {
    try {
      const raw = localStorage.getItem(LOCAL_INDEX_KEY);
      const all: LocalClientAsset[] = raw ? JSON.parse(raw) : [];
      localStorage.setItem(LOCAL_INDEX_KEY, JSON.stringify([entry, ...all]));
    } catch {
      // Ignorar si supera cuota local
    }
  }
  return entry;
}

export function deleteLocalAsset(assetId: string): void {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(LOCAL_INDEX_KEY);
    if (!raw) return;
    const all: LocalClientAsset[] = JSON.parse(raw);
    localStorage.setItem(
      LOCAL_INDEX_KEY,
      JSON.stringify(all.filter((a) => a.id !== assetId))
    );
  } catch {
    // Ignorar errores de almacenamiento
  }
}
