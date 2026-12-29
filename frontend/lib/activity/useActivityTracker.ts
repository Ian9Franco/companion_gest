"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { enqueueClientActivity, flushClientActivity } from "./clientTracker";
import { resolveScreenLabel, sanitizePath } from "./redact";

const HEARTBEAT_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Hook montado en el layout principal del dashboard:
 * - Emite `page.view` al cambiar de ruta (path sin query string + nombre de pantalla).
 * - Emite `presence.heartbeat` cada 5 min mientras la pestaña está visible.
 * - Vacía el batch pendiente con `navigator.sendBeacon` al ocultar/cerrar la pestaña.
 */
export function useActivityTracker(enabled: boolean): void {
  const pathname = usePathname();
  const lastPathRef = useRef<string | null>(null);
  const lastHeartbeatRef = useRef<number>(0);

  // Page view al cambiar de ruta
  useEffect(() => {
    if (!enabled || !pathname) return;
    const cleanPath = sanitizePath(pathname);
    if (lastPathRef.current === cleanPath) return;
    lastPathRef.current = cleanPath;

    enqueueClientActivity({
      category: "page_view",
      action: "page.view",
      entity_type: "page",
      entity_id: cleanPath,
      entity_label: resolveScreenLabel(cleanPath),
      metadata: { path: cleanPath },
    });
  }, [enabled, pathname]);

  // Heartbeat cada 5 min mientras la pestaña está visible + sendBeacon al cerrar
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    const sendHeartbeatIfVisible = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastHeartbeatRef.current < HEARTBEAT_INTERVAL_MS - 10_000) return;
      lastHeartbeatRef.current = now;
      const cleanPath = sanitizePath(window.location.pathname);
      enqueueClientActivity({
        category: "presence",
        action: "presence.heartbeat",
        entity_type: "page",
        entity_id: cleanPath,
        entity_label: resolveScreenLabel(cleanPath),
      });
    };

    // Primer heartbeat al entrar a la app
    sendHeartbeatIfVisible();

    const intervalId = window.setInterval(sendHeartbeatIfVisible, HEARTBEAT_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        sendHeartbeatIfVisible();
      } else {
        flushClientActivity(true);
      }
    };

    const onPageHide = () => {
      flushClientActivity(true);
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("beforeunload", onPageHide);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("beforeunload", onPageHide);
    };
  }, [enabled]);
}
