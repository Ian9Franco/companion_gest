"use client";

/** Precarga chunks de vistas por ruta (mismo módulo que cada `page.tsx`). */

const loaded = new Set<string>();

function runWhenIdle(task: () => void) {
  if (typeof requestIdleCallback !== "undefined") {
    requestIdleCallback(task, { timeout: 800 });
    return;
  }
  window.setTimeout(task, 80);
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
  "/team": () => import("@/components/team/TeamView"),
  "/tasks": () => import("@/components/tasks/TasksView"),
  "/bitacora": () => import("@/components/bitacora/BitacoraView"),
  "/planner": () => import("@/components/planner/PlannerView"),
  "/clients": () => import("@/components/clients/ClientsView"),
  "/resources": () => import("@/components/resources/ResourcesView"),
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

/** El menú puede incluir una ficha guardada o secciones según el perfil. */
export function preloadMenu(hrefs: string[], prefetch: (href: string) => void) {
  const targets = [...new Set(hrefs)].filter((href) => href !== window.location.pathname);
  // Next gestiona la concurrencia de rutas. No esperar al primer gesto.
  for (const href of targets) prefetch(href);

  let cancelled = false;
  // Evaluar los módulos de a uno cuando queda tiempo de CPU.
  function step() {
    if (cancelled) return;
    const href = targets.shift();
    if (!href) return;
    if (href.startsWith("/clients/")) preloadClientDossierJs();
    else preloadSectionJs(href);
    if (targets.length) runWhenIdle(step);
  }
  runWhenIdle(step);
  return () => { cancelled = true; };
}
