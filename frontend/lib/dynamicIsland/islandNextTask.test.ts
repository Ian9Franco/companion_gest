import { describe, expect, it } from "vitest";
import type { TaskItem } from "@/lib/types";
import {
  formatMinutesSpan,
  formatTaskTimeWindow,
  parseClockMinutes,
  resolveNextTaskSummary,
} from "./islandNextTask";

function makeTask(partial: Partial<TaskItem> & { id: string; startTime: string }): TaskItem {
  return {
    clientId: "",
    title: `Task ${partial.id}`,
    description: "",
    status: "en_progreso",
    priority: "media",
    category: "Redes",
    notes: "",
    internalNotes: "",
    planYear: 2026,
    planMonth: 11,
    planDay: 19,
    dayIndex: 5,
    durationDays: 1,
    endTime: "",
    dueDate: "2026-12-19",
    assigneeIds: ["u1"],
    createdBy: "u1",
    subtasks: [],
    tags: [],
    ...partial,
  } as TaskItem;
}

describe("islandNextTask", () => {
  it("parses valid HH:MM clocks and rejects invalid strings", () => {
    expect(parseClockMinutes("09:30")).toBe(570);
    expect(parseClockMinutes("23:59")).toBe(1439);
    expect(parseClockMinutes("24:00")).toBeNull();
    expect(parseClockMinutes("12:60")).toBeNull();
    expect(parseClockMinutes("invalid")).toBeNull();
    expect(parseClockMinutes("")).toBeNull();
  });

  it("formats durations and task time windows", () => {
    expect(formatMinutesSpan(0)).toBe("<1 min");
    expect(formatMinutesSpan(25)).toBe("25 min");
    expect(formatMinutesSpan(60)).toBe("1h");
    expect(formatMinutesSpan(95)).toBe("1h 35m");
    expect(formatTaskTimeWindow({ startTime: "10:00", endTime: "11:30" })).toBe("10:00–11:30");
    expect(formatTaskTimeWindow({ startTime: "10:00", endTime: "10:00" })).toBe("10:00");
    expect(formatTaskTimeWindow({ startTime: "10:00", endTime: "" })).toBe("10:00");
  });

  it("detects ongoing tasks inside their scheduled window", () => {
    const now = new Date(2026, 11, 19, 10, 20);
    const summary = resolveNextTaskSummary(
      [makeTask({ id: "1", startTime: "10:00", endTime: "11:00" })],
      now,
    );
    expect(summary?.kind).toBe("ongoing");
    expect(summary?.isImminent).toBe(true);
    expect(summary?.shortLabel).toBe("Ahora · 40 min");
  });

  it("marks upcoming tasks within 45 min as imminent", () => {
    const now = new Date(2026, 11, 19, 10, 0);
    const imminent = resolveNextTaskSummary(
      [makeTask({ id: "1", startTime: "10:25", endTime: "11:00" })],
      now,
    );
    expect(imminent?.kind).toBe("upcoming");
    expect(imminent?.isImminent).toBe(true);
    expect(imminent?.shortLabel).toBe("en 25 min");

    const later = resolveNextTaskSummary(
      [makeTask({ id: "2", startTime: "14:30", endTime: "15:00" })],
      now,
    );
    expect(later?.kind).toBe("upcoming");
    expect(later?.isImminent).toBe(false);
    expect(later?.shortLabel).toBe("14:30");
  });

  it("returns null when no valid future/ongoing tasks or now is null", () => {
    const now = new Date(2026, 11, 19, 18, 0);
    expect(resolveNextTaskSummary([], now)).toBeNull();
    expect(
      resolveNextTaskSummary([makeTask({ id: "1", startTime: "09:00", endTime: "10:00" })], now),
    ).toBeNull();
    expect(
      resolveNextTaskSummary([makeTask({ id: "1", startTime: "19:00" })], null),
    ).toBeNull();
  });
});
