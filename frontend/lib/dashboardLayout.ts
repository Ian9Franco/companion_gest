export const DASHBOARD_SECTIONS = [
  { id: "stats", label: "Indicadores" },
  { id: "pool", label: "Pool sin asignar" },
  { id: "meta", label: "Meta: KPIs y cambios" },
  { id: "production", label: "Producción del mes" },
  { id: "rail", label: "Agenda del día" },
] as const;

export type DashboardSectionId = (typeof DASHBOARD_SECTIONS)[number]["id"];

export type DashboardLayoutPrefs = Record<DashboardSectionId, boolean>;

export const DEFAULT_DASHBOARD_LAYOUT: DashboardLayoutPrefs = {
  stats: true,
  pool: true,
  meta: true,
  production: true,
  rail: true,
};

function storageKey(flavorId: string | null, userId: string | null): string {
  return `companion_dashboard_layout_v1_${flavorId ?? "default"}_${userId ?? "anon"}`;
}

export function readDashboardLayout(
  flavorId: string | null,
  userId: string | null,
): DashboardLayoutPrefs {
  if (typeof window === "undefined") return { ...DEFAULT_DASHBOARD_LAYOUT };
  try {
    const raw = window.localStorage.getItem(storageKey(flavorId, userId));
    if (!raw) return { ...DEFAULT_DASHBOARD_LAYOUT };
    const parsed = JSON.parse(raw) as Partial<DashboardLayoutPrefs>;
    return { ...DEFAULT_DASHBOARD_LAYOUT, ...parsed };
  } catch {
    return { ...DEFAULT_DASHBOARD_LAYOUT };
  }
}

export function writeDashboardLayout(
  flavorId: string | null,
  userId: string | null,
  prefs: DashboardLayoutPrefs,
): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(storageKey(flavorId, userId), JSON.stringify(prefs));
}
