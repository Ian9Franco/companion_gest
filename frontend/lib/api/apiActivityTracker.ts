"use client";

import { useEffect, useSyncExternalStore } from "react";

export type ApiRelayNodeId = "db" | "meta" | "web" | "sync";

export interface ApiActivitySnapshot {
  /** True cuando hay una operación activa relevante en curso (o recién terminada en ventana de linger). */
  visible: boolean;
  /** Cantidad real de requests activas en vuelo. */
  inFlight: number;
  /** Nodo activo hacia el cual viaja la señal en AgentRelay. */
  activeNode: ApiRelayNodeId;
  /** Descripción breve legible en español de la operación actual. */
  label: string;
  /** Incrementa en cada operación para re-disparar el pulso luminoso. */
  pulseKey: number;
}

const IGNORED_PATH_PREFIXES = [
  "/api/instagram-organic/media",
  "/api/spotify/now-playing",
  "/api/meta/sync-status",
  "/api/instagram-providers/quota",
  "/api/health",
  "/api/auth/",
];

const SHOW_DELAY_MS = 350;
const LINGER_AFTER_DONE_MS = 900;
const AUTO_REOPEN_COOLDOWN_MS = 4_500;

/**
 * Solo muestra el relay en la Dynamic Island para operaciones ACTIVAS de API/DB:
 * - Mutaciones (`POST`, `PUT`, `PATCH`, `DELETE`)
 * - Refrescos en vivo explícitos (`?refresh=1`, `?force=1`, `?sync=1`)
 * Ignora lecturas pasivas de caché (`GET`) para no abrir la isla al navegar o leer caché.
 */
function classifyActiveApiRequest(
  url: URL,
  method: string,
): { node: ApiRelayNodeId; label: string } | null {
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

  if (!isMutation && !isExplicitLiveRefresh) {
    return null;
  }

  if (pathname.startsWith("/api/meta/") || pathname.includes("/instagram-")) {
    return {
      node: "meta",
      label: pathname.includes("stories")
        ? "Consultando historias IG"
        : pathname.includes("sync")
          ? "Sincronizando Meta Ads"
          : "Actualizando Meta / IG API",
    };
  }

  if (pathname.includes("/tiendanube")) {
    return {
      node: "web",
      label: "Sincronizando Tiendanube",
    };
  }

  if (
    pathname.startsWith("/api/drive") ||
    pathname.startsWith("/api/pinterest") ||
    pathname.startsWith("/api/push")
  ) {
    return {
      node: "sync",
      label: pathname.startsWith("/api/drive")
        ? "Sincronizando Google Drive"
        : pathname.startsWith("/api/pinterest")
          ? "Sincronizando Pinterest"
          : "Sincronizando servicios",
    };
  }

  return {
    node: "db",
    label: "Guardando en Supabase DB",
  };
}

let snapshot: ApiActivitySnapshot = {
  visible: false,
  inFlight: 0,
  activeNode: "db",
  label: "Listo",
  pulseKey: 0,
};

const listeners = new Set<() => void>();
let installed = false;
let showTimer: number | null = null;
let hideTimer: number | null = null;
let lastClosedAt = 0;

function emit() {
  for (const listener of listeners) listener();
}

function updateSnapshot(patch: Partial<ApiActivitySnapshot>) {
  snapshot = { ...snapshot, ...patch };
  emit();
}

function onRequestStart(node: ApiRelayNodeId, label: string) {
  if (hideTimer !== null) {
    window.clearTimeout(hideTimer);
    hideTimer = null;
  }

  const nextInFlight = snapshot.inFlight + 1;
  updateSnapshot({
    inFlight: nextInFlight,
    activeNode: node,
    label,
    pulseKey: snapshot.pulseKey + 1,
  });

  // Cooldown tras cierre para evitar que la isla se abra repetidamente
  const now = Date.now();
  if (!snapshot.visible && now - lastClosedAt < AUTO_REOPEN_COOLDOWN_MS) {
    return;
  }

  // Solo abre si la operación supera el umbral (evita flashes en operaciones instantáneas)
  if (!snapshot.visible && showTimer === null) {
    showTimer = window.setTimeout(() => {
      showTimer = null;
      if (snapshot.inFlight > 0) {
        updateSnapshot({ visible: true });
      }
    }, SHOW_DELAY_MS);
  }
}

function onRequestEnd() {
  const nextInFlight = Math.max(0, snapshot.inFlight - 1);
  updateSnapshot({ inFlight: nextInFlight });

  if (nextInFlight === 0) {
    if (showTimer !== null) {
      window.clearTimeout(showTimer);
      showTimer = null;
    }
    if (snapshot.visible) {
      if (hideTimer !== null) window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => {
        hideTimer = null;
        if (snapshot.inFlight === 0) {
          lastClosedAt = Date.now();
          updateSnapshot({ visible: false });
        }
      }, LINGER_AFTER_DONE_MS);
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

    onRequestStart(classified.node, classified.label);
    try {
      return await nativeFetch(input, init);
    } finally {
      onRequestEnd();
    }
  };
}

const SERVER_SNAPSHOT: ApiActivitySnapshot = {
  visible: false,
  inFlight: 0,
  activeNode: "db",
  label: "Listo",
  pulseKey: 0,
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
