"use client";

import { useEffect, useState } from "react";
import {
  ISLAND_NOTIFICATIONS_OPENED_EVENT,
  ISLAND_OPEN_NOTIFICATIONS_EVENT,
} from "./islandConstants";

/**
 * Activa el beam líquido de la Dynamic Island únicamente cuando existen
 * notificaciones sin leer que el usuario aún no vio (no abrió el panel de
 * notificaciones desde que llegaron).
 *
 * - NO se acciona ni se re-emite al desplegar/contraer la Dynamic Island.
 * - Al abrir las notificaciones (desde la isla o desde la campana), marca los
 *   IDs actuales como vistos y deja de emitir de inmediato.
 * - Si llega una nueva notificación sin leer (ID nuevo), vuelve a activarse.
 */
export function useIslandNotificationBeam(unreadNotificationIds: string[]): boolean {
  const [seenIds, setSeenIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const acknowledgeCurrent = () => {
      if (unreadNotificationIds.length === 0) return;
      setSeenIds((prev) => {
        let changed = false;
        const next = new Set(prev);
        for (const id of unreadNotificationIds) {
          if (!next.has(id)) {
            next.add(id);
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    };

    window.addEventListener(ISLAND_OPEN_NOTIFICATIONS_EVENT, acknowledgeCurrent);
    window.addEventListener(ISLAND_NOTIFICATIONS_OPENED_EVENT, acknowledgeCurrent);
    return () => {
      window.removeEventListener(ISLAND_OPEN_NOTIFICATIONS_EVENT, acknowledgeCurrent);
      window.removeEventListener(ISLAND_NOTIFICATIONS_OPENED_EVENT, acknowledgeCurrent);
    };
  }, [unreadNotificationIds]);

  return unreadNotificationIds.some((id) => !seenIds.has(id));
}
