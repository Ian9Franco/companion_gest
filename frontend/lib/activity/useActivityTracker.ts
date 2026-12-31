"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { enqueueClientActivity, flushClientActivity } from "./clientTracker";
import { resolveScreenLabel, sanitizePath } from "./redact";
import {
  classifyCopyTarget,
  collectSessionOriginContext,
  extractSafeElementLabel,
} from "./interactionHelpers";

const HEARTBEAT_INTERVAL_MS = 5 * 60 * 1000;
const CLICK_DEDUPE_MS = 600;

/**
 * Hook montado en el layout principal del dashboard (solo activo cuando el usuario dio consentimiento):
 * - Emite `session.context` 1 vez (origen/referrer, UTM, dispositivo, viewport, PWA).
 * - Emite `page.view` al cambiar de ruta (path sin query string + nombre de pantalla).
 * - Emite `interaction` (`ui.click` con etiqueta segura y `ui.copy` SOLO metadata: largo + origen, jamás el texto).
 * - Emite `presence.heartbeat` cada 5 min mientras la pestaña está visible.
 * - Vacía el batch pendiente con `navigator.sendBeacon` al ocultar/cerrar la pestaña.
 */
export function useActivityTracker(enabled: boolean): void {
  const pathname = usePathname();
  const lastPathRef = useRef<string | null>(null);
  const lastHeartbeatRef = useRef<number>(0);
  const sessionLoggedRef = useRef(false);
  const lastClickRef = useRef<{ sig: string; at: number }>({ sig: "", at: 0 });

  // Contexto de origen de sesión (1 sola vez por carga)
  useEffect(() => {
    if (!enabled || sessionLoggedRef.current || typeof window === "undefined") return;
    sessionLoggedRef.current = true;
    const ctx = collectSessionOriginContext();
    const cleanPath = sanitizePath(window.location.pathname);

    enqueueClientActivity({
      category: "presence",
      action: "session.context",
      entity_type: "session",
      entity_id: ctx.referrerHost,
      entity_label: `${ctx.deviceType}${ctx.isPwa ? " · PWA" : ""} · ${ctx.referrerHost}`,
      metadata: {
        path: cleanPath,
        ...ctx,
      },
    });
  }, [enabled]);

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

  // Interacciones UI (clicks en botones/links y copias estructurales sin contenido)
  useEffect(() => {
    if (!enabled || typeof document === "undefined") return;

    const onClick = (ev: MouseEvent) => {
      const target = ev.target as Element | null;
      const actionable = target?.closest?.('button, a, [role="button"], [data-track]');
      if (!actionable) return;
      if (actionable.closest("[data-telemetry-ignore]")) return;

      const label = extractSafeElementLabel(actionable);
      if (!label) return;
      const cleanPath = sanitizePath(window.location.pathname);
      const sig = `${cleanPath}|${label}`;
      const now = Date.now();
      if (lastClickRef.current.sig === sig && now - lastClickRef.current.at < CLICK_DEDUPE_MS) {
        return;
      }
      lastClickRef.current = { sig, at: now };

      enqueueClientActivity({
        category: "interaction",
        action: "ui.click",
        entity_type: actionable.tagName.toLowerCase(),
        entity_id: cleanPath,
        entity_label: label,
        metadata: {
          path: cleanPath,
          tag: actionable.tagName.toLowerCase(),
          label,
        },
      });
    };

    const onCopy = () => {
      const selected = typeof window.getSelection === "function"
        ? (window.getSelection()?.toString() ?? "")
        : "";
      const { target, length } = classifyCopyTarget(selected, document.activeElement);
      const cleanPath = sanitizePath(window.location.pathname);

      enqueueClientActivity({
        category: "interaction",
        action: "ui.copy",
        entity_type: target,
        entity_id: cleanPath,
        entity_label: `copy:${target}`,
        metadata: {
          path: cleanPath,
          target,
          length,
        },
      });
    };

    document.addEventListener("click", onClick, true);
    document.addEventListener("copy", onCopy, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("copy", onCopy, true);
    };
  }, [enabled]);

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

    sendHeartbeatIfVisible();
    const intervalId = window.setInterval(sendHeartbeatIfVisible, HEARTBEAT_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") sendHeartbeatIfVisible();
      else flushClientActivity(true);
    };

    const onPageHide = () => flushClientActivity(true);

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
