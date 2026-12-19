import type { TaskItem } from "@/lib/types";

export const IMMINENT_TASK_WINDOW_MIN = 45;

export type NextTaskSummary = {
  task: TaskItem;
  kind: "ongoing" | "upcoming";
  /** Minutos hasta que empieza (upcoming) o minutos restantes (ongoing). */
  minutesDelta: number;
  isImminent: boolean;
  /** Etiqueta corta para chip compacto, ej. "Ahora · 25m" o "en 18 min". */
  shortLabel: string;
  /** Etiqueta descriptiva para panel expandido. */
  detailLabel: string;
};

/** Parsea "HH:MM" en minutos desde medianoche (0..1439), o null si no es válido. */
export function parseClockMinutes(clock: string | undefined | null): number | null {
  if (!clock) return null;
  const trimmed = clock.trim();
  const match = /^(\d{1,2}):(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return hours * 60 + minutes;
}

export function formatMinutesSpan(totalMinutes: number): string {
  const clamped = Math.max(0, Math.round(totalMinutes));
  if (clamped <= 0) return "<1 min";
  if (clamped < 60) return `${clamped} min`;
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}

export function formatTaskTimeWindow(task: Pick<TaskItem, "startTime" | "endTime">): string {
  const start = parseClockMinutes(task.startTime) !== null ? task.startTime.trim() : "";
  const end = parseClockMinutes(task.endTime) !== null ? task.endTime.trim() : "";
  if (start && end && start !== end) return `${start}–${end}`;
  return start;
}

/**
 * Encuentra la tarea en curso o la próxima tarea pendiente de hoy con horario válido.
 */
export function resolveNextTaskSummary(
  incompleteTasks: TaskItem[],
  now: Date | null,
): NextTaskSummary | null {
  if (!now || incompleteTasks.length === 0) return null;

  const nowMin = now.getHours() * 60 + now.getMinutes();

  let ongoingCandidate: { task: TaskItem; startMin: number; endMin: number } | null = null;
  let upcomingCandidate: { task: TaskItem; startMin: number } | null = null;

  for (const task of incompleteTasks) {
    const startMin = parseClockMinutes(task.startTime);
    if (startMin === null) continue;

    const parsedEnd = parseClockMinutes(task.endTime);
    const endMin =
      parsedEnd !== null && parsedEnd > startMin ? parsedEnd : Math.min(1440, startMin + 60);

    if (startMin <= nowMin && nowMin < endMin) {
      if (!ongoingCandidate || startMin < ongoingCandidate.startMin) {
        ongoingCandidate = { task, startMin, endMin };
      }
      continue;
    }

    if (startMin > nowMin) {
      if (!upcomingCandidate || startMin < upcomingCandidate.startMin) {
        upcomingCandidate = { task, startMin };
      }
    }
  }

  if (ongoingCandidate) {
    const remaining = Math.max(1, ongoingCandidate.endMin - nowMin);
    const span = formatMinutesSpan(remaining);
    return {
      task: ongoingCandidate.task,
      kind: "ongoing",
      minutesDelta: remaining,
      isImminent: true,
      shortLabel: `Ahora · ${span}`,
      detailLabel: `En horario · quedan ${span}`,
    };
  }

  if (upcomingCandidate) {
    const until = upcomingCandidate.startMin - nowMin;
    const isImminent = until <= IMMINENT_TASK_WINDOW_MIN;
    const span = formatMinutesSpan(until);
    const startClock = upcomingCandidate.task.startTime.trim();
    const shortLabel = until <= 180 ? `en ${span}` : startClock;
    const detailLabel =
      until <= 180 ? `Próxima en ${span} (${startClock})` : `Próxima a las ${startClock}`;
    return {
      task: upcomingCandidate.task,
      kind: "upcoming",
      minutesDelta: until,
      isImminent,
      shortLabel,
      detailLabel,
    };
  }

  return null;
}
