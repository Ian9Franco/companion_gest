import {
  type ActivityCategory,
  type ActivityEventInput,
  type ActivityEventPayload,
} from "./types";

const MAX_ACTION_LEN = 80;
const MAX_ENTITY_LABEL_LEN = 200;
const MAX_ERROR_LEN = 1000;
const MAX_METADATA_BYTES = 4096;

/** Claves que nunca deben salir en metadata ni siquiera parcialmente. */
const SENSITIVE_KEY_RE =
  /(pass(word|wd)?|pwd|secret|token|api[-_]?key|auth(orization)?|cookie|credential|private[-_]?key|email|e[-_]?mail|mail|phone|telefono|celular|chat[-_]?text|message[-_]?text|body|content|raw[-_]?message|prompt)/i;

/** Patrones sensibles dentro de strings libres. */
const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const JWT_RE = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g;
const BEARER_RE = /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}\b/gi;
const META_TOKEN_RE = /\bEAA[A-Za-z0-9]{16,}\b/g;
const API_KEY_RE = /\b(?:sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|ghp_[A-Za-z0-9]{20,})\b/g;

/** Claves booleanas de estado explícitamente permitidas aunque contengan la palabra "token". */
const SAFE_BOOLEAN_KEYS = new Set(["tokenExpired"]);

/** En eventos de chat solo permitimos metadata estructural segura (nunca texto del mensaje). */
const CHAT_ALLOWED_METADATA_KEYS = new Set([
  "channel",
  "chatId",
  "chatType",
  "clientId",
  "length",
  "hasAttachments",
  "attachmentCount",
  "memberCount",
]);

export function redactString(input: string, maxLen?: number): string {
  const cleaned = input
    .replace(JWT_RE, "[redacted-jwt]")
    .replace(BEARER_RE, "Bearer [redacted]")
    .replace(META_TOKEN_RE, "[redacted-meta-token]")
    .replace(API_KEY_RE, "[redacted-key]")
    .replace(EMAIL_RE, "[redacted-email]")
    .trim();

  if (maxLen && cleaned.length > maxLen) {
    return cleaned.slice(0, maxLen);
  }
  return cleaned;
}

function redactOptional(value: string | null | undefined, maxLen: number): string | null {
  if (value == null) return null;
  const cleaned = redactString(String(value), maxLen);
  return cleaned.length > 0 ? cleaned : null;
}

function redactValue(value: unknown, depth: number): unknown {
  if (value == null) return null;
  if (typeof value === "boolean" || typeof value === "number") {
    return Number.isFinite(value as number) || typeof value === "boolean" ? value : null;
  }
  if (typeof value === "string") {
    return redactString(value, 300);
  }
  if (depth >= 3) {
    return "[nested]";
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactValue(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) continue;
      out[k] = redactValue(v, depth + 1);
    }
    return out;
  }
  return null;
}

export function redactMetadata(
  raw: Record<string, unknown> | undefined,
  category: ActivityCategory,
): Record<string, unknown> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};

  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    const isSafeBool = SAFE_BOOLEAN_KEYS.has(key) && typeof value === "boolean";
    if (!isSafeBool && SENSITIVE_KEY_RE.test(key)) continue;
    if (category === "chat" && !CHAT_ALLOWED_METADATA_KEYS.has(key)) continue;
    out[key] = redactValue(value, 0);
  }

  try {
    const serialized = JSON.stringify(out);
    if (serialized.length <= MAX_METADATA_BYTES) return out;
    return {
      _truncated: true,
      keys: Object.keys(out).slice(0, 15),
    };
  } catch {
    return {};
  }
}

export function sanitizePath(rawPath: string): string {
  const withoutQuery = rawPath.split("?")[0]?.split("#")[0] ?? "/";
  const trimmed = withoutQuery.trim() || "/";
  const normalized = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return normalized.slice(0, 160);
}

export function resolveScreenLabel(rawPath: string): string {
  const path = sanitizePath(rawPath);
  if (path === "/") return "Inicio";
  if (path === "/planner") return "Planificador";
  if (path === "/tasks") return "Tareas";
  if (path === "/clients") return "Clientes";
  if (path.startsWith("/clients/")) return "Ficha de cliente";
  if (path === "/pauta") return "Pauta";
  if (path === "/bitacora") return "Bitácora";
  if (path === "/resources") return "Recursos";
  if (path === "/team") return "Equipo y Chat";
  if (path === "/commissions") return "Comisiones";
  if (path === "/tva") return "TVA";
  return path;
}

function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function buildActivityEvent(input: ActivityEventInput): ActivityEventPayload {
  const occurredMs = input.occurred_at ? Date.parse(input.occurred_at) : Date.now();
  const occurredIso = Number.isNaN(occurredMs)
    ? new Date().toISOString()
    : new Date(occurredMs).toISOString();

  return {
    id: input.id && /^[0-9a-f-]{36}$/i.test(input.id) ? input.id : generateUuid(),
    occurred_at: occurredIso,
    flavor_id: (input.flavor_id || "companion").trim().slice(0, 64),
    user_id: input.user_id ?? null,
    user_display_name: redactOptional(input.user_display_name, 120),
    category: input.category,
    action: redactString(input.action || "unknown", MAX_ACTION_LEN) || "unknown",
    entity_type: redactOptional(input.entity_type, 64),
    entity_id: redactOptional(input.entity_id, 120),
    entity_label: redactOptional(input.entity_label, MAX_ENTITY_LABEL_LEN),
    status: input.status === "error" ? "error" : "ok",
    error_message: redactOptional(input.error_message, MAX_ERROR_LEN),
    source: input.source === "client" ? "client" : "server",
    app_env:
      (typeof process !== "undefined" && process.env?.VERCEL_ENV) ||
      (typeof process !== "undefined" && process.env?.NODE_ENV) ||
      "production",
    metadata: redactMetadata(input.metadata, input.category),
  };
}
