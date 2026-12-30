"use client";

import { useEffect, useSyncExternalStore } from "react";

export type ApiRelayNodeId = "db" | "meta" | "web" | "sync" | "auth";

export interface ApiActiveProcess {
  id: string;
  node: ApiRelayNodeId;
  label: string;
  needsAuth: boolean;
  startedAt: number;
}

export interface ApiActivitySnapshot {
  /** True cuando hay una operación activa relevante en curso (o recién terminada en ventana de linger). */
  visible: boolean;
  /** Cantidad real de requests activas en vuelo. */
  inFlight: number;
  /** Nodo principal más reciente (compatibilidad con IslandCompact). */
  activeNode: ApiRelayNodeId;
  /** Todos los nodos actualmente activos o en ventana de linger (multi-proceso). */
  activeNodes: ApiRelayNodeId[];
  /** Cantidad de procesos simultáneos por nodo. */
  nodeCounts: Partial<Record<ApiRelayNodeId, number>>;
  /** Descripción específica actual por nodo (solo nodos activos/recientes). */
  nodeLabels: Partial<Record<ApiRelayNodeId, string>>;
  /** Nodos que ya terminaron recientemente y están en ventana de linger. */
  recentNodes: ApiRelayNodeId[];
  /** True si alguno de los procesos activos/recientes pasa por verificación de Auth / sesión. */
  hasAuthChain: boolean;
  /** True si la etapa de Auth está activa actualmente (o recién disparada). */
  authActive: boolean;
  /** Descripción breve del paso previo (Auth / sesión) cuando aplica. */
  authLabel: string | null;
  /** Lista resumida de procesos en curso o recién completados (para mostrar multi-proceso). */
  processes: Array<{
    node: ApiRelayNodeId;
    label: string;
    active: boolean;
    count: number;
  }>;
  /** Descripción breve legible en español de la operación principal actual. */
  label: string;
  /** Incrementa en cada operación para re-disparar el pulso luminoso. */
  pulseKey: number;
  /** Timestamp de la última actividad para calcular duración adaptativa de la isla. */
  lastActivityAt: number;
}

const IGNORED_PATH_PREFIXES = [
  "/api/activity",
  "/api/instagram-organic/media",
  "/api/spotify/now-playing",
  "/api/meta/sync-status",
  "/api/instagram-providers/quota",
  "/api/health",
];

const SHOW_DELAY_MS = 280;
const LINGER_AFTER_DONE_MS = 1_900;
const NODE_LINGER_MS = 2_400;
const AUTH_PULSE_MS = 950;
const AUTO_REOPEN_COOLDOWN_MS = 3_800;

export type ClassifiedApiRequest = {
  node: ApiRelayNodeId;
  label: string;
  needsAuth: boolean;
  authLabel?: string;
};

/**
 * Clasifica todas las rutas `/api/*` con textos específicos sobre qué se está consultando
 * o actualizando, y si requieren un paso previo de Auth / sesión.
 */
export function classifyActiveApiRequest(
  url: URL,
  method: string,
): ClassifiedApiRequest | null {
  const pathname = url.pathname;
  if (!pathname.startsWith("/api/")) return null;
  for (const prefix of IGNORED_PATH_PREFIXES) {
    if (pathname.startsWith(prefix)) return null;
  }

  const isMutation = method !== "GET" && method !== "HEAD";
  const isExplicitLiveRefresh =
    url.searchParams.get("refresh") === "1" ||
    url.searchParams.get("force") === "1" ||
    url.searchParams.get("sync") === "1";

  if (pathname.startsWith("/api/auth/")) {
    if (!isMutation) return null;
    return {
      node: "auth",
      label: pathname.includes("login")
        ? "Iniciando sesión en Companion"
        : "Verificando autenticación",
      needsAuth: true,
      authLabel: pathname.includes("login") ? "Validando credenciales" : "Verificando sesión",
    };
  }

  if (!isMutation && !isExplicitLiveRefresh) {
    return null;
  }

  // --- Meta Ads & Instagram ---
  if (pathname.startsWith("/api/meta/")) {
    if (pathname === "/api/meta/sync") {
      return {
        node: "meta",
        label: "Sincronizando métricas Meta Ads",
        needsAuth: true,
        authLabel: "Sesión y permisos Meta",
      };
    }
    if (pathname === "/api/meta/sync-lock") {
      return {
        node: "meta",
        label: "Coordinando turno de sync Meta",
        needsAuth: true,
        authLabel: "Verificando rol y turno",
      };
    }
    if (pathname.startsWith("/api/meta/credentials/test")) {
      return {
        node: "meta",
        label: "Validando token con Graph API",
        needsAuth: true,
        authLabel: "Admin · token cifrado",
      };
    }
    if (pathname.startsWith("/api/meta/credentials")) {
      return {
        node: "meta",
        label:
          method === "DELETE"
            ? "Desconectando token de Meta"
            : method === "PATCH"
              ? "Actualizando cuentas del token"
              : "Guardando credencial de Meta",
        needsAuth: true,
        authLabel: "Verificando rol admin",
      };
    }
    if (pathname.startsWith("/api/meta/ad-accounts/import")) {
      return {
        node: "meta",
        label: "Importando clientes desde Meta",
        needsAuth: true,
        authLabel: "Permisos de agencia",
      };
    }
    if (pathname.startsWith("/api/meta/ad-accounts")) {
      return {
        node: "meta",
        label: "Consultando cuentas publicitarias",
        needsAuth: true,
        authLabel: "Sesión y token Meta",
      };
    }
    if (pathname.startsWith("/api/meta/ad-preview")) {
      return {
        node: "meta",
        label: "Cargando vista previa del anuncio",
        needsAuth: true,
        authLabel: "Sesión Meta",
      };
    }
    if (pathname.startsWith("/api/meta/creative-thumbnail")) {
      return {
        node: "meta",
        label: "Obteniendo miniatura creativa",
        needsAuth: true,
        authLabel: "Sesión Meta",
      };
    }
    if (pathname.startsWith("/api/meta/organic-media")) {
      return {
        node: "meta",
        label: "Consultando media orgánica IG",
        needsAuth: true,
        authLabel: "Sesión IG",
      };
    }
    return {
      node: "meta",
      label: "Consultando Meta Graph API",
      needsAuth: true,
      authLabel: "Verificando sesión",
    };
  }

  if (pathname.includes("/instagram-organic/sync-all")) {
    return {
      node: "meta",
      label: "Sincronizando feed IG del equipo",
      needsAuth: true,
      authLabel: "Permisos de agencia",
    };
  }
  if (pathname.includes("/instagram-stories") || pathname.includes("/stories")) {
    return {
      node: "meta",
      label: "Consultando historias de Instagram",
      needsAuth: true,
      authLabel: "Sesión y proveedor IG",
    };
  }
  if (pathname.includes("/instagram-organic")) {
    return {
      node: "meta",
      label: "Actualizando feed orgánico IG",
      needsAuth: true,
      authLabel: "Sesión y proveedor IG",
    };
  }
  if (pathname.includes("/meta-message-templates")) {
    return {
      node: "meta",
      label:
        method === "DELETE"
          ? "Eliminando plantilla de Meta"
          : "Guardando plantillas de mensajes",
      needsAuth: true,
      authLabel: "Sesión de agencia",
    };
  }

  // --- Tiendanube ---
  if (pathname.includes("/tiendanube/oauth")) {
    return {
      node: "web",
      label: "Conectando OAuth Tiendanube",
      needsAuth: true,
      authLabel: "Validando sesión OAuth",
    };
  }
  if (pathname.includes("/tiendanube")) {
    return {
      node: "web",
      label: isMutation
        ? "Sincronizando órdenes de Tiendanube"
        : "Refrescando métricas Tiendanube",
      needsAuth: true,
      authLabel: "Sesión y tienda",
    };
  }

  // --- Cron ---
  if (pathname.startsWith("/api/cron/meta-sync")) {
    return {
      node: "meta",
      label: "Ejecutando cron de Meta Ads",
      needsAuth: false,
    };
  }
  if (pathname.startsWith("/api/cron/instagram-organic")) {
    return {
      node: "meta",
      label: "Ejecutando cron de feed IG",
      needsAuth: false,
    };
  }
  if (pathname.startsWith("/api/cron/tiendanube-sync")) {
    return {
      node: "web",
      label: "Ejecutando cron de Tiendanube",
      needsAuth: false,
    };
  }

  // --- Servicios externos ---
  if (pathname.startsWith("/api/drive")) {
    return {
      node: "sync",
      label:
        method === "DELETE"
          ? "Eliminando archivo en Drive"
          : method === "POST"
            ? "Subiendo o creando en Drive"
            : "Refrescando carpetas de Drive",
      needsAuth: true,
      authLabel: "Sesión Google Drive",
    };
  }
  if (pathname.startsWith("/api/pinterest/oauth")) {
    return {
      node: "sync",
      label: "Conectando OAuth Pinterest",
      needsAuth: true,
      authLabel: "Sesión Pinterest",
    };
  }
  if (pathname.startsWith("/api/pinterest/sync")) {
    return {
      node: "sync",
      label: "Sincronizando tableros Pinterest",
      needsAuth: true,
      authLabel: "Sesión Pinterest",
    };
  }
  if (pathname.startsWith("/api/pinterest/favorites")) {
    return {
      node: "sync",
      label: "Actualizando favoritos Pinterest",
      needsAuth: true,
      authLabel: "Sesión de usuario",
    };
  }
  if (pathname.startsWith("/api/pinterest/connect-token")) {
    return {
      node: "sync",
      label: "Vinculando token Pinterest",
      needsAuth: true,
      authLabel: "Verificando sesión",
    };
  }
  if (pathname.startsWith("/api/pinterest")) {
    return {
      node: "sync",
      label: "Consultando librería Pinterest",
      needsAuth: true,
      authLabel: "Sesión Pinterest",
    };
  }
  if (pathname.startsWith("/api/signup-approval")) {
    return {
      node: "sync",
      label: pathname.includes("notify")
        ? "Enviando correo vía Resend"
        : "Procesando aprobación de cuenta",
      needsAuth: true,
      authLabel: "Verificando aprobación",
    };
  }
  if (pathname.startsWith("/api/giphy")) {
    return {
      node: "sync",
      label: "Buscando GIFs en Giphy",
      needsAuth: false,
    };
  }
  if (pathname.startsWith("/api/weather")) {
    return {
      node: "sync",
      label: "Actualizando clima Buenos Aires",
      needsAuth: false,
    };
  }
  if (pathname.startsWith("/api/open-path")) {
    return {
      node: "sync",
      label: "Abriendo ruta local del equipo",
      needsAuth: false,
    };
  }
  if (pathname.startsWith("/api/media-control")) {
    return {
      node: "sync",
      label: "Enviando control multimedia",
      needsAuth: false,
    };
  }

  // --- Supabase DB (clientes, competidores, showcase, etc.) ---
  if (pathname.includes("/ad-accounts")) {
    return {
      node: "db",
      label:
        method === "DELETE"
          ? "Desvinculando cuenta publicitaria"
          : "Vinculando cuenta publicitaria",
      needsAuth: true,
      authLabel: "Verificando permisos",
    };
  }
  if (pathname.includes("/competitors")) {
    return {
      node: "db",
      label:
        method === "DELETE"
          ? "Eliminando competidor en DB"
          : "Guardando competidor en DB",
      needsAuth: true,
      authLabel: "Verificando sesión",
    };
  }
  if (pathname.startsWith("/api/dashboard/showcase")) {
    return {
      node: "db",
      label: "Refrescando showcase del dashboard",
      needsAuth: true,
      authLabel: "Sesión de agencia",
    };
  }
  if (pathname.startsWith("/api/clients/")) {
    return {
      node: "db",
      label:
        method === "DELETE"
          ? "Eliminando registro de cliente"
          : "Guardando datos del cliente",
      needsAuth: true,
      authLabel: "Verificando sesión",
    };
  }

  return {
    node: "db",
    label:
      method === "DELETE"
        ? "Eliminando en Supabase DB"
        : isExplicitLiveRefresh
          ? "Refrescando datos desde Supabase"
          : "Guardando cambios en Supabase DB",
    needsAuth: true,
    authLabel: "Verificando sesión",
  };
}

let nextProcessId = 1;
const activeProcesses = new Map<string, ApiActiveProcess>();
const recentByNode = new Map<
  ApiRelayNodeId,
  { label: string; needsAuth: boolean; finishedAt: number }
>();

let snapshot: ApiActivitySnapshot = {
  visible: false,
  inFlight: 0,
  activeNode: "db",
  activeNodes: [],
  nodeCounts: {},
  nodeLabels: {},
  recentNodes: [],
  hasAuthChain: false,
  authActive: false,
  authLabel: null,
  processes: [],
  label: "Listo",
  pulseKey: 0,
  lastActivityAt: 0,
};

const listeners = new Set<() => void>();
let installed = false;
let showTimer: number | null = null;
let hideTimer: number | null = null;
let authCoolTimer: number | null = null;
let nodeCleanupTimer: number | null = null;
let lastClosedAt = 0;
let lastActiveNode: ApiRelayNodeId = "db";
let lastPrimaryLabel = "Listo";
let lastAuthLabel: string | null = null;
let authPulseUntil = 0;

function emit() {
  for (const listener of listeners) listener();
}

function rebuildSnapshot(extra?: { pulse?: boolean; lastActivityAt?: number }) {
  const now = Date.now();
  // Prune expired lingering nodes
  for (const [nodeId, info] of recentByNode.entries()) {
    if (now - info.finishedAt >= NODE_LINGER_MS) {
      recentByNode.delete(nodeId);
    }
  }

  const nodeCounts: Partial<Record<ApiRelayNodeId, number>> = {};
  const nodeLabels: Partial<Record<ApiRelayNodeId, string>> = {};
  const activeNodeSet = new Set<ApiRelayNodeId>();
  let hasAuthChain = false;

  // Older active processes first, newest overrides node label
  const sortedActive = [...activeProcesses.values()].sort(
    (a, b) => a.startedAt - b.startedAt,
  );
  for (const proc of sortedActive) {
    activeNodeSet.add(proc.node);
    nodeCounts[proc.node] = (nodeCounts[proc.node] ?? 0) + 1;
    nodeLabels[proc.node] = proc.label;
    if (proc.needsAuth) hasAuthChain = true;
  }

  const recentNodes: ApiRelayNodeId[] = [];
  for (const [nodeId, info] of recentByNode.entries()) {
    if (!activeNodeSet.has(nodeId)) {
      recentNodes.push(nodeId);
      nodeLabels[nodeId] = info.label;
      if (info.needsAuth) hasAuthChain = true;
    }
  }

  const processes: ApiActivitySnapshot["processes"] = [];
  for (const nodeId of activeNodeSet) {
    processes.push({
      node: nodeId,
      label: nodeLabels[nodeId] ?? "Procesando",
      active: true,
      count: nodeCounts[nodeId] ?? 1,
    });
  }
  for (const nodeId of recentNodes) {
    processes.push({
      node: nodeId,
      label: nodeLabels[nodeId] ?? "Completado",
      active: false,
      count: 1,
    });
  }

  const newest = sortedActive[sortedActive.length - 1];
  if (newest) {
    lastActiveNode = newest.node;
    lastPrimaryLabel = newest.label;
  }

  const authInFlight = activeNodeSet.has("auth") || authPulseUntil > now;
  const activeNodes = [...activeNodeSet];

  snapshot = {
    ...snapshot,
    inFlight: activeProcesses.size,
    activeNode: lastActiveNode,
    activeNodes,
    nodeCounts,
    nodeLabels,
    recentNodes,
    hasAuthChain: hasAuthChain || activeNodeSet.has("auth"),
    authActive: authInFlight && (hasAuthChain || activeNodeSet.has("auth")),
    authLabel: hasAuthChain || activeNodeSet.has("auth") ? (lastAuthLabel ?? "Verificando sesión") : null,
    processes,
    label: lastPrimaryLabel,
    pulseKey: extra?.pulse ? snapshot.pulseKey + 1 : snapshot.pulseKey,
    lastActivityAt: extra?.lastActivityAt ?? snapshot.lastActivityAt,
  };
  emit();
}

function scheduleNodeCleanup() {
  if (nodeCleanupTimer !== null) window.clearTimeout(nodeCleanupTimer);
  nodeCleanupTimer = window.setTimeout(() => {
    nodeCleanupTimer = null;
    rebuildSnapshot();
  }, NODE_LINGER_MS + 60);
}

function onRequestStart(classified: ClassifiedApiRequest): string {
  const id = `p-${nextProcessId++}`;
  const now = Date.now();

  if (hideTimer !== null) {
    window.clearTimeout(hideTimer);
    hideTimer = null;
  }

  activeProcesses.set(id, {
    id,
    node: classified.node,
    label: classified.label,
    needsAuth: classified.needsAuth,
    startedAt: now,
  });

  if (classified.needsAuth) {
    lastAuthLabel = classified.authLabel ?? "Verificando sesión";
    authPulseUntil = now + AUTH_PULSE_MS;
    if (authCoolTimer !== null) window.clearTimeout(authCoolTimer);
    authCoolTimer = window.setTimeout(() => {
      authCoolTimer = null;
      rebuildSnapshot();
    }, AUTH_PULSE_MS + 40);
  }

  rebuildSnapshot({ pulse: true, lastActivityAt: now });

  // Cooldown tras cierre para evitar que la isla se abra repetidamente en ráfagas cortas
  if (!snapshot.visible && now - lastClosedAt < AUTO_REOPEN_COOLDOWN_MS) {
    return id;
  }

  // Abre si la operación supera el umbral (evita flashes en operaciones instantáneas)
  if (!snapshot.visible && showTimer === null) {
    showTimer = window.setTimeout(() => {
      showTimer = null;
      if (activeProcesses.size > 0) {
        snapshot = { ...snapshot, visible: true };
        emit();
      }
    }, SHOW_DELAY_MS);
  }

  return id;
}

function onRequestEnd(id: string) {
  const proc = activeProcesses.get(id);
  activeProcesses.delete(id);

  if (proc) {
    recentByNode.set(proc.node, {
      label: proc.label,
      needsAuth: proc.needsAuth,
      finishedAt: Date.now(),
    });
    scheduleNodeCleanup();
  }

  rebuildSnapshot({ lastActivityAt: Date.now() });

  if (activeProcesses.size === 0) {
    if (showTimer !== null) {
      window.clearTimeout(showTimer);
      showTimer = null;
    }
    if (snapshot.visible) {
      if (hideTimer !== null) window.clearTimeout(hideTimer);
      // Si pasaron varios nodos en la cadena, deja un poco más de tiempo para leerlos
      const distinctCount = new Set([
        ...snapshot.activeNodes,
        ...snapshot.recentNodes,
      ]).size;
      const linger = LINGER_AFTER_DONE_MS + Math.min(2, Math.max(0, distinctCount - 1)) * 650;
      hideTimer = window.setTimeout(() => {
        hideTimer = null;
        if (activeProcesses.size === 0) {
          lastClosedAt = Date.now();
          snapshot = { ...snapshot, visible: false };
          emit();
        }
      }, linger);
    }
  }
}

function extractUrlAndMethod(
  input: RequestInfo | URL,
  init?: RequestInit,
): { url: URL; method: string } | null {
  try {
    const rawUrl =
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    const url = new URL(rawUrl, window.location.origin);
    if (url.origin !== window.location.origin) return null;
    const method = (
      init?.method ??
      (typeof input === "object" && "method" in input && input.method ? input.method : "GET")
    ).toUpperCase();
    return { url, method };
  } catch {
    return null;
  }
}

export function installApiActivityTracker(): void {
  if (installed || typeof window === "undefined" || typeof window.fetch !== "function") return;
  installed = true;

  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const meta = extractUrlAndMethod(input, init);
    const classified = meta ? classifyActiveApiRequest(meta.url, meta.method) : null;
    if (!classified) {
      return nativeFetch(input, init);
    }

    const processId = onRequestStart(classified);
    try {
      return await nativeFetch(input, init);
    } finally {
      onRequestEnd(processId);
    }
  };
}

const SERVER_SNAPSHOT: ApiActivitySnapshot = {
  visible: false,
  inFlight: 0,
  activeNode: "db",
  activeNodes: [],
  nodeCounts: {},
  nodeLabels: {},
  recentNodes: [],
  hasAuthChain: false,
  authActive: false,
  authLabel: null,
  processes: [],
  label: "Listo",
  pulseKey: 0,
  lastActivityAt: 0,
};

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function getSnapshot() {
  return snapshot;
}

export function useApiActivity(): ApiActivitySnapshot {
  useEffect(() => {
    installApiActivityTracker();
  }, []);

  return useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SNAPSHOT);
}
