"use client";

import type { ClientActivityEventInput } from "./types";

const ENDPOINT = "/api/activity/track";
const FLUSH_DELAY_MS = 1500;
const MAX_QUEUE_SIZE = 30;

let queue: ClientActivityEventInput[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;

function generateClientUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function flushClientActivity(useBeacon = false): void {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (queue.length === 0) return;

  const batch = queue.slice(0, MAX_QUEUE_SIZE);
  queue = queue.slice(MAX_QUEUE_SIZE);
  const body = JSON.stringify({ events: batch });

  if (
    useBeacon &&
    typeof navigator !== "undefined" &&
    typeof navigator.sendBeacon === "function"
  ) {
    try {
      const blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon(ENDPOINT, blob);
      return;
    } catch {
      // Fallback a fetch keepalive
    }
  }

  try {
    void fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      credentials: "same-origin",
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Nunca romper el flujo del usuario
  }
}

export function enqueueClientActivity(
  event: ClientActivityEventInput,
  options?: { immediate?: boolean; useBeacon?: boolean },
): void {
  if (typeof window === "undefined") return;

  queue.push({
    ...event,
    id: event.id ?? generateClientUuid(),
    occurred_at: event.occurred_at ?? new Date().toISOString(),
  });

  if (options?.immediate || queue.length >= 10) {
    flushClientActivity(Boolean(options?.useBeacon));
    return;
  }

  if (!flushTimer) {
    flushTimer = setTimeout(() => {
      flushClientActivity(false);
    }, FLUSH_DELAY_MS);
  }
}
