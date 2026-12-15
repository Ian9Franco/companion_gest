"use client";

/** Precarga chunks de vistas por ruta (mismo módulo que cada `page.tsx`). */

const loaded = new Set<string>();

function runWhenIdle(task: () => void) {
  if (typeof requestIdleCallback !== "undefined") {
    requestIdleCallback(task, { timeout: 5_000 });
    return;
  }
  window.setTimeout(task, 400);
}

/** Resuelve el prefijo de sección principal (`/clients/xyz` → `/clients`). */
export function sectionHrefKey(href: string): string {
  const path = href.split("?")[0] || "/";
  if (path === "/") return "/";
  const segments = path.split("/").filter(Boolean);
  return `/${segments[0] ?? ""}`;
}

const LOADERS: Record<string, () => Promise<unknown>> = {
  "/": () => import("@/components/dashboard/DashboardView"),
  "/tasks": () => import("@/components/tasks/TasksView"),
  "/planner": () => import("@/components/planner/PlannerView"),
  "/clients": () => import("@/components/clients/ClientsView"),
  "/resources": () => import("@/components/resources/ResourcesView"),
  "/team": () => import("@/components/team/TeamView"),
  "/commissions": () => import("@/components/commissions/CommissionsView"),
};

/** Importa el bundle JS de una sección una sola vez. */
export function preloadSectionJs(href: string): void {
  if (typeof window === "undefined") return;
  const key = sectionHrefKey(href);
  const load = LOADERS[key];
  if (!load || loaded.has(key)) return;
  loaded.add(key);
  void load().catch(() => {
    loaded.delete(key);
  });
}

/** Antes de entrar a `/clients/:id` (hover / touch en la lista). */
export function warmClientDossierRoute(clientId: string, prefetch?: (href: string) => void): void {
  preloadClientDossierJs();
  const href = `/clients/${clientId}`;
  prefetch?.(href);
}

/** Ficha 360 (ruta dinámica). */
export function preloadClientDossierJs(): void {
  if (typeof window === "undefined") return;
  const key = "__dossier__";
  if (loaded.has(key)) return;
  loaded.add(key);
  void import("@/components/clients/ClientDossierPage").catch(() => {
    loaded.delete(key);
  });
}

/** Tras login: precarga el resto de secciones en segundo plano sin bloquear la UI. */
export function preloadAllSectionsIdle(currentPath: string): void {
  if (typeof window === "undefined") return;
  const currentKey = sectionHrefKey(currentPath);
  const keys = Object.keys(LOADERS);
  let i = 0;
  const step = () => {
    while (i < keys.length) {
      const key = keys[i++]!;
      if (key === currentKey) continue;
      preloadSectionJs(key);
      if (i < keys.length) {
        runWhenIdle(step);
        return;
      }
    }
    runWhenIdle(() => preloadClientDossierJs());
  };
  runWhenIdle(step);
}