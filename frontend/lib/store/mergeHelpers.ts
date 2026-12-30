import type { TaskItem, TeamMessage } from "../types";

export function mergeServerMessages(
  prev: TeamMessage[],
  server: TeamMessage[]
): TeamMessage[] {
  const serverIds = new Set(server.map((message) => message.id));
  const pending = prev.filter((message) => !serverIds.has(message.id));
  return [...server, ...pending];
}

export function mergeTaskRow(
  prev: TaskItem[],
  event: "INSERT" | "UPDATE" | "DELETE",
  row: TaskItem | null,
  id: string,
  prepend = false
): TaskItem[] {
  if (event === "DELETE") return prev.filter((item) => item.id !== id);
  if (!row) return prev;
  const index = prev.findIndex((item) => item.id === id);
  if (index === -1) return prepend ? [row, ...prev] : [...prev, row];
  const prior = prev[index];
  const merged: TaskItem = { ...prior, ...row };
  if (!row.itemType && prior.itemType) merged.itemType = prior.itemType;
  if (!row.contentType && prior.contentType) merged.contentType = prior.contentType;
  const next = prev.slice();
  next[index] = merged;
  return next;
}

export function sanitizeOutboundMessages(
  messages: TeamMessage[],
  currentUserId: string | null
): TeamMessage[] {
  return messages.map((message) => {
    const outbound =
      message.sendState === "sending" ||
      message.sendState === "failed" ||
      message.pendingSync;
    if (!outbound) return message;
    if (!currentUserId || message.authorId !== currentUserId) {
      const { sendState: _s, sendError: _e, pendingSync: _p, ...rest } = message;
      return rest;
    }
    if (message.sendState === "sending") {
      return {
        ...message,
        sendState: "failed" as const,
        pendingSync: false,
        sendError:
          message.sendError ?? "Envío interrumpido — tocá Reintentar si corresponde.",
      };
    }
    if (message.sendState === "failed") {
      const { pendingSync: _p, sendError, ...rest } = message;
      return {
        ...rest,
        sendState: "failed" as const,
        pendingSync: false,
        sendError:
          sendError ?? "Envío no completado — usá Reintentar si querés subirlo.",
      };
    }
    return message;
  });
}

export function messagesForLocalPersistence(
  messages: TeamMessage[],
  currentUserId: string | null
): TeamMessage[] {
  return messages.slice(-200).map((message) => {
    const outbound =
      message.sendState === "sending" ||
      message.sendState === "failed" ||
      message.pendingSync;
    if (!outbound) return message;
    if (!currentUserId || message.authorId !== currentUserId) {
      const { sendState: _s, sendError: _e, pendingSync: _p, ...rest } = message;
      return rest;
    }
    return { ...message, pendingSync: false };
  });
}

export function applyRow<T extends { id: string }>(
  prev: T[],
  event: "INSERT" | "UPDATE" | "DELETE",
  row: T | null,
  id: string,
  prepend = false
): T[] {
  if (event === "DELETE") return prev.filter((item) => item.id !== id);
  if (!row) return prev;
  const index = prev.findIndex((item) => item.id === id);
  if (index === -1) return prepend ? [row, ...prev] : [...prev, row];
  const next = prev.slice();
  next[index] = row;
  return next;
}
