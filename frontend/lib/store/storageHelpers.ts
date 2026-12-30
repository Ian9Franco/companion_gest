import type { AppSection } from "../types";
import type { TimeTheme } from "./types";

export const STORAGE_KEY_PREFIX = "companion_gest_state_v3_";
export const storageKeyFor = (flavorId: string) =>
  `${STORAGE_KEY_PREFIX}${flavorId || "palo-alto"}`;

export const AUTH_STORAGE_KEY_PREFIX = "companion_workspace_v4_";
export const accountStorageKey = (userId: string, flavorId: string) =>
  `${AUTH_STORAGE_KEY_PREFIX}${userId}_${flavorId}`;

export const FLAVOR_STORAGE_KEY = "companion_selected_flavor_v1";
export const FLAVOR_COOKIE_NAME = "companion_flavor";
export const DELETED_CLIENTS_KEY = "companion_deleted_client_ids";

export function detectCurrentSection(fallback: AppSection = "general"): AppSection {
  if (typeof window === "undefined") return fallback;
  const p = window.location.pathname || "/";
  if (p.startsWith("/planner")) return "planner";
  if (p.startsWith("/clients")) return "clients";
  if (p.startsWith("/tasks")) return "tasks";
  if (p.startsWith("/resources")) return "resources";
  if (p.startsWith("/team")) return "team";
  if (p.startsWith("/commissions")) return "commissions";
  if (p === "/") return "general";
  return fallback;
}

export function detectTimeTheme(): TimeTheme {
  const h = new Date().getHours();
  if (h >= 6 && h < 13) return "morning";
  if (h >= 13 && h < 20) return "afternoon";
  return "night";
}

export function readStoredStringList(key: string, defaults: readonly string[]): string[] {
  if (typeof window === "undefined") return [...defaults];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [...defaults];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
    }
  } catch {
    // Ignorar localStorage corrupto
  }
  return [...defaults];
}

export function writeStoredStringList(key: string, list: string[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Ignorar error de cuota
  }
}

export function removeLocalEntries(prefixes: string[]): void {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i);
      if (key && prefixes.some((prefix) => key.startsWith(prefix))) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // Storage is unavailable in some browser modes.
  }
}

export function readCachedFlavor(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const fromStorage = localStorage.getItem(FLAVOR_STORAGE_KEY);
    if (fromStorage) return fromStorage;
  } catch {
    // Ignorar error de acceso a localStorage
  }
  try {
    const match = document.cookie
      .split("; ")
      .find((entry) => entry.startsWith(`${FLAVOR_COOKIE_NAME}=`));
    if (match) {
      const value = decodeURIComponent(match.split("=").slice(1).join("="));
      if (value) {
        try {
          localStorage.setItem(FLAVOR_STORAGE_KEY, value);
        } catch {
          // Ignorar
        }
        return value;
      }
    }
  } catch {
    // Ignorar
  }
  return null;
}

export function writeCachedFlavor(flavorId: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(FLAVOR_STORAGE_KEY, flavorId);
  } catch {
    // Ignorar cuota excedida
  }
  try {
    document.cookie = `${FLAVOR_COOKIE_NAME}=${encodeURIComponent(flavorId)}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {
    // Ignorar
  }
}

export function clearCachedFlavor(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(FLAVOR_STORAGE_KEY);
  } catch {
    // Ignorar
  }
  try {
    document.cookie = `${FLAVOR_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
  } catch {
    // Ignorar
  }
}

export function readDeletedClientIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = JSON.parse(localStorage.getItem(DELETED_CLIENTS_KEY) || "[]");
    return new Set(Array.isArray(raw) ? raw.map(String) : []);
  } catch {
    return new Set();
  }
}

export function rememberDeletedClient(id: string): void {
  const ids = readDeletedClientIds();
  ids.add(id);
  localStorage.setItem(DELETED_CLIENTS_KEY, JSON.stringify([...ids]));
}
