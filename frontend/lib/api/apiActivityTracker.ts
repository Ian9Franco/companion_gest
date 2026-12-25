"use client";

import { useEffect, useSyncExternalStore } from "react";

export type ApiRelayNodeId = "db" | "meta" | "web" | "sync";

export interface ApiActivitySnapshot {
  /** True cuando hay una consulta relevante en curso (o recién terminada en ventana de linger). */
  visible: boolean;
  /** Cantidad real de requests en vuelo. */
  inFlight: number;
  /** Nodo activo hacia el cual viaja la señal en AgentRelay. */
  activeNode: ApiRelayNodeId;
  /** Descripción breve legible en español de la consulta actual. */
  label: string;
  /** Incrementa en cada request para re-disparar el pulso luminoso. */
  pulseKey: number;
}

const IGNORED_PATH_PREFIXES = [
  "/api/instagram-organic/media",
  "/api/spotify/now-playing",
  "/api/meta/sync-status",
  "/api/instagram-providers/quota",
  "/api/health",
];

function classifyApiPath(pathname: string, method: string): { node: ApiRelayNodeId; label: string } | null {
  if (!pathname.startsWith("/api/")) return null;
  for (const prefix of IGNORED_PATH_PREFIXES) {
    if (pathname.startsWith(prefix)) return null;
  }

  const isWrite = method !== "GET" && method !== "HEAD";

  if (pathname.startsWith("/api/meta/") || pathname.includes("/instagram-")) {
    return {
      node: "meta",
      label: pathname.includes("stories")
        ? "Consultando historias IG"
        : pathname.includes("sync")
          ? "Sincronizando Meta Ads"
          : "Consultando Meta / IG API",
    };
  }

  if (pathname.includes("/tiendanube")) {
    return {
      node: "web",
      label: "Consultando Tiendanube",
    };
  }

  if (
    pathname.startsWith("/api/drive") ||
    pathname.startsWith("/api/pinterest") ||
    pathname.startsWith("/api/push") ||
    pathname.startsWith("/api/dashboard/showcase")
  ) {
    return {
      node: "sync",
      label: pathname.startsWith("/api/drive")
        ? "Sincronizando Google Drive"
        : pathname.startsWith("/api/pinterest")
          ? "Consultando Pinterest"
          : "Sincronizando servicios",
    };
  }

  return {
    node: "db",
    label: isWrite ? "Guardando en Supabase DB" : "Consultando Supabase DB",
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

  // Evita parpadeos en respuestas instantáneas (<180ms); abre el relay solo si la consulta se percibe
  if (!snapshot.visible && showTimer === null) {
    showTimer = window.setTimeout(() => {
      showTimer = null;
      if (snapshot.inFlight > 0) {
        updateSnapshot({ visible: true });
      }
    }, 180);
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
          updateSnapshot({ visible: false });
        }
      }, 950);
    }
  }
}

function extractUrlAndMethod(input: RequestInfo | URL, init?: RequestInit): { pathname: string; method: string } | null {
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
    return { pathname: url.pathname, method };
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
    const classified = meta ? classifyApiPath(meta.pathname, meta.method) : null;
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
