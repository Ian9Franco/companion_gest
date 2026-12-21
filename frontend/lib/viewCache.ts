"use client";

import { useEffect, useRef } from "react";

/**
 * Última vista de cada sección, por agencia.
 * Solo restaura estado de UI (filtros, tab, cliente del planificador) — sin tocar routing.
 */

export type PlannerMode = "agenda" | "week" | "month";

export interface PlannerViewState {
  clientId: string;
  mode: PlannerMode;
  year: number;
  month: number;
  day: number;
  taskId?: string;
  onlyUnassigned?: boolean;
  /** Panel derecho del planificador (editor) visible en vista agenda */
  inspectorOpen?: boolean;
}

export type TasksMode = "board" | "list" | "client";

export interface TasksViewState {
  mode?: TasksMode;
  /** Orden en Tareas: más nuevas primero o agrupado por cliente (no oculta filas). */
  sortBy?: "recent" | "client";
  /** @deprecated use clientIds — legacy single-client filter */
  clientId?: string | "all";
  /** Filtro opcional de clientes en vista «Por cliente»; vacío = todos */
  clientIds?: string[];
  onlyMyTasks?: boolean;
  assigneeScope?: "mine" | "team" | "unassigned";
  unreadFirst?: boolean;
}

export interface ClientsViewState {
  listMode?: "active" | "archived";
  category?: string;
  groupByCategory?: boolean;
  activeClientId?: string | null;
}

export interface ResourcesViewState {
  kind?: string;
  entry?: "all" | "link" | "sop";
  category?: string;
  resourceId?: string | null;
}

export interface TeamViewState {
  channelId?: string;
}

export interface CommissionsViewState {
  tab?: "summary" | "matrix" | "extras";
  month?: number;
  year?: number;
  memberId?: string;
}

export interface DashboardViewState {
  memberId?: string | "all" | "unassigned";
  statsMonth?: number;
  statsYear?: number;
}

export interface LastViews {
  planner?: PlannerViewState;
  tasks?: TasksViewState;
  clients?: ClientsViewState;
  resources?: ResourcesViewState;
  team?: TeamViewState;
  commissions?: CommissionsViewState;
  dashboard?: DashboardViewState;
  dossierTab?: Record<string, string>;
}

const STORAGE_PREFIX = "companion_last_view_v1_";
const memoryCache = new Map<string, LastViews>();

function storageKey(flavorId: string) {
  return `${STORAGE_PREFIX}${flavorId}`;
}

export function readLastViews(flavorId: string): LastViews {
  if (typeof window === "undefined" || !flavorId) return {};
  const cached = memoryCache.get(flavorId);
  if (cached) return cached;
  try {
    const raw = localStorage.getItem(storageKey(flavorId));
    if (!raw) {
      memoryCache.set(flavorId, {});
      return {};
    }
    const parsed = JSON.parse(raw) as LastViews;
    const result = parsed && typeof parsed === "object" ? parsed : {};
    memoryCache.set(flavorId, result);
    return result;
  } catch {
    return {};
  }
}

export function patchLastView<K extends keyof LastViews>(
  flavorId: string,
  section: K,
  value: Partial<LastViews[K]>
) {
  if (typeof window === "undefined" || !flavorId || !value) return;
  const all = { ...readLastViews(flavorId) };
  const prev = all[section];
  const base = prev && typeof prev === "object" ? prev : {};
  all[section] = { ...base, ...value } as LastViews[K];
  memoryCache.set(flavorId, all);
  try {
    localStorage.setItem(storageKey(flavorId), JSON.stringify(all));
  } catch {
    // Ignorar cuota excedida
  }
}

/**
 * Persiste filtros/tabs de la sección. La restauración corre en useEffect (post-paint) para no
 * interferir con transiciones del App Router.
 */
export function usePersistView<K extends keyof LastViews>(
  flavorId: string | null,
  section: K,
  snapshot: LastViews[K] | undefined,
  restore: (saved: LastViews) => void,
  scope = ""
) {
  const restoreRef = useRef(restore);
  const snapshotRef = useRef(snapshot);
  const skipWrite = useRef(true);
  const serialized = JSON.stringify(snapshot ?? null);

  useEffect(() => {
    restoreRef.current = restore;
    snapshotRef.current = snapshot;
  });

  useEffect(() => {
    if (!flavorId) return;
    skipWrite.current = true;
    restoreRef.current(readLastViews(flavorId));
  }, [flavorId, scope]);

  useEffect(() => {
    if (!flavorId || snapshotRef.current === undefined) return;
    if (skipWrite.current) {
      skipWrite.current = false;
      return;
    }
    patchLastView(flavorId, section, snapshotRef.current as Partial<LastViews[K]>);
  }, [flavorId, section, serialized]);

  return true;
}