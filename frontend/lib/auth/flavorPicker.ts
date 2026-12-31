export const AR_TIMEZONE = "America/Argentina/Buenos_Aires";
const REMEMBER_KEY_PREFIX = "companion:flavor-remember-today:v1:";

export interface UserFlavorOption {
  id: string;
  name: string;
  tagline: string;
  logo: string;
  color: string;
}

export interface PendingFlavorSelection {
  userId: string;
  displayName: string;
  flavors: UserFlavorOption[];
  preselectedFlavorId: string;
}

export function getArgentinaTodayKey(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: AR_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function readRememberedFlavorForToday(
  userId: string,
  now: Date = new Date(),
): string | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    const raw = localStorage.getItem(`${REMEMBER_KEY_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { flavorId?: unknown; dateKey?: unknown };
    if (
      typeof parsed.flavorId === "string" &&
      parsed.flavorId &&
      parsed.dateKey === getArgentinaTodayKey(now)
    ) {
      return parsed.flavorId;
    }
    localStorage.removeItem(`${REMEMBER_KEY_PREFIX}${userId}`);
  } catch {
    // Ignore corrupt or unavailable localStorage.
  }
  return null;
}

export function writeRememberedFlavorForToday(
  userId: string,
  flavorId: string,
  now: Date = new Date(),
): void {
  if (typeof window === "undefined" || !userId || !flavorId) return;
  try {
    localStorage.setItem(
      `${REMEMBER_KEY_PREFIX}${userId}`,
      JSON.stringify({ flavorId, dateKey: getArgentinaTodayKey(now) }),
    );
  } catch {
    // Ignore quota errors.
  }
}

export function clearRememberedFlavorForToday(userId: string): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    localStorage.removeItem(`${REMEMBER_KEY_PREFIX}${userId}`);
  } catch {
    // Ignore errors.
  }
}

/**
 * Decide si después de un login nuevo se debe mostrar el selector de flavor.
 * - 0 o 1 flavor: entra directo.
 * - 2+ flavors: siempre pregunta, salvo que exista "Recordar por hoy" vigente (hora AR).
 */
export function resolvePostLoginFlavorDecision(input: {
  flavors: UserFlavorOption[];
  activeFlavorId: string | null;
  rememberedFlavorId: string | null;
}): {
  needsPicker: boolean;
  preselectedFlavorId: string | null;
} {
  const { flavors, activeFlavorId, rememberedFlavorId } = input;
  if (flavors.length === 0) {
    return { needsPicker: false, preselectedFlavorId: null };
  }
  const ids = new Set(flavors.map((f) => f.id));
  const preselectedFlavorId =
    (activeFlavorId && ids.has(activeFlavorId) ? activeFlavorId : null) ??
    flavors[0]!.id;

  if (flavors.length === 1) {
    return { needsPicker: false, preselectedFlavorId: flavors[0]!.id };
  }

  if (rememberedFlavorId && ids.has(rememberedFlavorId)) {
    return { needsPicker: false, preselectedFlavorId: rememberedFlavorId };
  }

  return { needsPicker: true, preselectedFlavorId };
}
