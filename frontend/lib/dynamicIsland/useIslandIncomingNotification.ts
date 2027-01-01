"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { NotificationItem } from "@/lib/types";
import { isVisibleUnreadNotification } from "@/lib/notifications/filters";
import { DEFAULT_ACTIVITY_TTL_MS } from "./islandActivities";

/**
 * Misma heurística que `HeaderMentionToast` para no duplicar dos avisos
 * superpuestos arriba al centro cuando llega una mención de chat o DM.
 */
function isHandledByHeaderMentionToast(n: NotificationItem): boolean {
  if (n.read) return false;
  const titleLower = n.title.toLowerCase();
  if (titleLower.includes("mensaje directo")) return true;
  if (titleLower.includes("mencion") || titleLower.includes("meet")) return true;
  if (n.kind === "team_message" && (n.href.startsWith("/team") || n.body.includes("@"))) {
    return true;
  }
  return false;
}

export function useIslandIncomingNotification(params: {
  notifications: NotificationItem[];
  currentUserId: string | null;
  hydrated: boolean;
  isBusy: boolean;
  ttlMs?: number;
}) {
  const {
    notifications,
    currentUserId,
    hydrated,
    isBusy,
    ttlMs = DEFAULT_ACTIVITY_TTL_MS.notification,
  } = params;

  const [incomingNotification, setIncomingNotification] =
    useState<NotificationItem | null>(null);
  const seededRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const timerRef = useRef<number | null>(null);

  const dismissIncomingNotification = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setIncomingNotification(null);
  }, []);

  useEffect(() => {
    if (!hydrated) return;

    const mine = notifications.filter((n) =>
      isVisibleUnreadNotification(n, currentUserId),
    );

    if (!seededRef.current) {
      seededRef.current = true;
      for (const n of mine) seenIdsRef.current.add(n.id);
      return;
    }

    const fresh = mine.find(
      (n) => !seenIdsRef.current.has(n.id) && !isHandledByHeaderMentionToast(n),
    );
    for (const n of mine) seenIdsRef.current.add(n.id);

    if (!fresh || isBusy) return;

    setIncomingNotification(fresh);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setIncomingNotification((cur) => (cur?.id === fresh.id ? null : cur));
      timerRef.current = null;
    }, ttlMs);
  }, [notifications, currentUserId, hydrated, isBusy, ttlMs]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  return {
    incomingNotification,
    dismissIncomingNotification,
  };
}
