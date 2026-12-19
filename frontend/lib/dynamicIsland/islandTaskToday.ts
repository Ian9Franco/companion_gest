import type { TaskItem } from "@/lib/types";
import { AGENDA_SEEN_KEY, MONTH_SHORT_ES } from "./islandConstants";

export function isTaskForToday(task: TaskItem, now: Date): boolean {
  const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate(),
  ).padStart(2, "0")}`;
  if (task.dueDate?.slice(0, 10) === iso) return true;
  const daysFromStart = Math.round(
    (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) -
      Date.UTC(task.planYear, task.planMonth, task.planDay)) /
      86_400_000,
  );
  return (
    task.planDay > 0 &&
    daysFromStart >= 0 &&
    daysFromStart < Math.max(1, task.durationDays || 1)
  );
}

export function readSeenAgendaSig(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem(AGENDA_SEEN_KEY) ?? "";
}

export function formatIslandClock(now: Date): string {
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

export function formatIslandDateLabel(now: Date): string {
  return `${now.getDate()} ${MONTH_SHORT_ES[now.getMonth()]}`;
}

/** Placeholder con el mismo ancho que un reloj HH:MM (evita saltos pre-hydration). */
export const ISLAND_CLOCK_PLACEHOLDER = "00:00";