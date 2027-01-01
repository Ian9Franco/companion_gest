import type { ProfileIconId } from "@/components/ui/ProfileIcon";
import type { TeamMember } from "@/lib/types";

export const AUTH_SESSION_SNAPSHOT_KEY = "companion_auth_session_snapshot_v1";
export const AUTH_SESSION_SNAPSHOT_COOKIE = "companion_auth_session_v1";
export const AUTH_SESSION_SNAPSHOT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export interface AuthSessionMemberSnapshot {
  id: string;
  name: string;
  email: string;
  role: string;
  icon: string;
  color: string;
  avatarUrl?: string;
  appRole?: "admin" | "member";
  username?: string;
}

export interface AuthSessionSnapshot {
  v: 1;
  userId: string;
  flavorId: string;
  allowedFlavorIds: string[];
  member: AuthSessionMemberSnapshot;
  savedAt: number;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function parseMember(raw: unknown, userId: string): AuthSessionMemberSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const member = raw as Record<string, unknown>;
  if (member.id !== userId) return null;
  if (!isNonEmptyString(member.name) || !isNonEmptyString(member.role)) return null;
  if (!isNonEmptyString(member.icon) || !isNonEmptyString(member.color)) return null;
  return {
    id: userId,
    name: member.name.trim(),
    email: typeof member.email === "string" ? member.email : "",
    role: member.role.trim(),
    icon: member.icon.trim(),
    color: member.color.trim(),
    avatarUrl: typeof member.avatarUrl === "string" ? member.avatarUrl : undefined,
    appRole: member.appRole === "admin" ? "admin" : "member",
    username: typeof member.username === "string" ? member.username : undefined,
  };
}

/** Parsea un snapshot de UI. Nunca incluye tokens: no autoriza datos por sí solo. */
export function parseAuthSessionSnapshot(
  raw: unknown,
  now: number = Date.now(),
): AuthSessionSnapshot | null {
  let value = raw;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      value = JSON.parse(trimmed.startsWith("%") ? decodeURIComponent(trimmed) : trimmed);
    } catch {
      try {
        value = JSON.parse(decodeURIComponent(trimmed));
      } catch {
        return null;
      }
    }
  }
  if (!value || typeof value !== "object") return null;
  const parsed = value as Record<string, unknown>;
  if (parsed.v !== 1) return null;
  if (!isNonEmptyString(parsed.userId) || !isNonEmptyString(parsed.flavorId)) return null;
  if (!Array.isArray(parsed.allowedFlavorIds)) return null;
  const allowedFlavorIds = parsed.allowedFlavorIds.filter(isNonEmptyString);
  if (!allowedFlavorIds.includes(parsed.flavorId)) return null;
  if (typeof parsed.savedAt !== "number" || !Number.isFinite(parsed.savedAt)) return null;
  if (now - parsed.savedAt > AUTH_SESSION_SNAPSHOT_MAX_AGE_MS) return null;
  const member = parseMember(parsed.member, parsed.userId);
  if (!member) return null;
  return {
    v: 1,
    userId: parsed.userId,
    flavorId: parsed.flavorId,
    allowedFlavorIds,
    member,
    savedAt: parsed.savedAt,
  };
}

export function memberFromAuthSnapshot(snapshot: AuthSessionSnapshot): TeamMember {
  return {
    id: snapshot.member.id,
    name: snapshot.member.name,
    email: snapshot.member.email,
    role: snapshot.member.role,
    icon: snapshot.member.icon as ProfileIconId,
    color: snapshot.member.color,
    avatarUrl: snapshot.member.avatarUrl,
    appRole: snapshot.member.appRole,
    username: snapshot.member.username,
    status: "online",
  };
}

export function buildAuthSessionSnapshot(input: {
  userId: string;
  flavorId: string;
  allowedFlavorIds: string[];
  member?: Partial<TeamMember> | null;
  now?: number;
}): AuthSessionSnapshot | null {
  const allowedFlavorIds = input.allowedFlavorIds.filter(isNonEmptyString);
  if (!isNonEmptyString(input.userId) || !isNonEmptyString(input.flavorId)) return null;
  if (!allowedFlavorIds.includes(input.flavorId)) return null;
  const member = input.member;
  return {
    v: 1,
    userId: input.userId,
    flavorId: input.flavorId,
    allowedFlavorIds,
    member: {
      id: input.userId,
      name: (member?.name || member?.username || "Usuario").trim() || "Usuario",
      email: member?.email ?? "",
      role: (member?.role || "Colaborador").trim() || "Colaborador",
      icon: (member?.icon || "sparkles").trim() || "sparkles",
      color: (member?.color || "#F6C8E4").trim() || "#F6C8E4",
      avatarUrl: member?.avatarUrl,
      appRole: member?.appRole === "admin" ? "admin" : "member",
      username: member?.username,
    },
    savedAt: input.now ?? Date.now(),
  };
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  try {
    const match = document.cookie
      .split("; ")
      .find((entry) => entry.startsWith(`${name}=`));
    if (!match) return null;
    return decodeURIComponent(match.split("=").slice(1).join("="));
  } catch {
    return null;
  }
}

function writeCookie(name: string, value: string, maxAgeSec: number): void {
  if (typeof document === "undefined") return;
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSec}; SameSite=Lax`;
  } catch {
    // Cookie jar may be unavailable.
  }
}

export function readAuthSessionSnapshot(): AuthSessionSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const fromStorage = parseAuthSessionSnapshot(
      localStorage.getItem(AUTH_SESSION_SNAPSHOT_KEY),
    );
    if (fromStorage) return fromStorage;
  } catch {
    // Ignore storage access errors.
  }
  return parseAuthSessionSnapshot(readCookie(AUTH_SESSION_SNAPSHOT_COOKIE));
}

export function writeAuthSessionSnapshot(snapshot: AuthSessionSnapshot): void {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(snapshot);
  try {
    localStorage.setItem(AUTH_SESSION_SNAPSHOT_KEY, serialized);
  } catch {
    // Ignore quota errors.
  }
  writeCookie(
    AUTH_SESSION_SNAPSHOT_COOKIE,
    serialized,
    Math.floor(AUTH_SESSION_SNAPSHOT_MAX_AGE_MS / 1000),
  );
}

export function clearAuthSessionSnapshot(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(AUTH_SESSION_SNAPSHOT_KEY);
  } catch {
    // Ignore storage access errors.
  }
  writeCookie(AUTH_SESSION_SNAPSHOT_COOKIE, "", 0);
}
