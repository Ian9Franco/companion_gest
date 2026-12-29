import "server-only";

import { after } from "next/server";
import { buildActivityEvent } from "./redact";
import type { ActivityEventInput, ActivityEventPayload } from "./types";

const INGEST_TIMEOUT_MS = 2000;
const MAX_BATCH_SIZE = 100;

let pendingQueue: ActivityEventPayload[] = [];
let flushScheduled = false;

function getIngestConfig(): { url: string; secret: string } | null {
  const url = process.env.COPENHAGEN_EVENTS_URL?.trim();
  const secret = process.env.COMPANION_INGEST_SECRET?.trim();
  if (!url || !secret) return null;
  return { url, secret };
}

async function sendBatch(
  url: string,
  secret: string,
  events: ActivityEventPayload[],
): Promise<void> {
  if (events.length === 0) return;
  for (let i = 0; i < events.length; i += MAX_BATCH_SIZE) {
    const chunk = events.slice(i, i + MAX_BATCH_SIZE);
    try {
      await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${secret}`,
        },
        body: JSON.stringify({ events: chunk }),
        signal: AbortSignal.timeout(INGEST_TIMEOUT_MS),
      });
    } catch {
      // Fire-and-forget: nunca bloquear ni romper el flujo del usuario
    }
  }
}

async function drainPendingQueue(): Promise<void> {
  flushScheduled = false;
  if (pendingQueue.length === 0) return;
  const cfg = getIngestConfig();
  const batch = pendingQueue;
  pendingQueue = [];
  if (!cfg) return;
  await sendBatch(cfg.url, cfg.secret, batch);
}

function scheduleFlush(): void {
  if (flushScheduled) return;
  flushScheduled = true;

  try {
    after(async () => {
      await drainPendingQueue();
    });
  } catch {
    // Fuera de un request context de Next.js (ej. scripts/tests): drenar en microtask
    queueMicrotask(() => {
      void drainPendingQueue();
    });
  }
}

/**
 * Emisor server-side fire-and-forget hacia Copenhagen.
 * - Agrupa múltiples eventos generados durante el mismo request en un único batch.
 * - Si falta `COPENHAGEN_EVENTS_URL` o `COMPANION_INGEST_SECRET`, es no-op.
 * - Nunca lanza ni bloquea la respuesta al usuario.
 */
export function trackActivity(
  eventOrEvents: ActivityEventInput | ActivityEventInput[],
): void {
  if (!getIngestConfig()) return;

  const list = Array.isArray(eventOrEvents) ? eventOrEvents : [eventOrEvents];
  if (list.length === 0) return;

  for (const item of list) {
    try {
      pendingQueue.push(buildActivityEvent(item));
    } catch {
      // Ignorar eventos malformados
    }
  }

  if (pendingQueue.length > 0) {
    scheduleFlush();
  }
}
