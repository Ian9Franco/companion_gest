import { describe, expect, it } from "vitest";
import type { TaskItem } from "@/lib/types";
import {
  reconcileFailedTaskCreate,
  reconcileFailedTaskSave,
  taskSaveFingerprint,
} from "@/lib/taskOptimisticRollback";

function baseTask(overrides: Partial<TaskItem> = {}): TaskItem {
  return {
    id: "task-1",
    clientId: "client-1",
    title: "Original",
    description: "",
    status: "en_progreso",
    priority: "media",
    category: "Gestión",
    contentType: "Diseño",
    platforms: [],
    platformStatuses: {},
    pubCount: 0,
    disCount: 0,
    vidCount: 0,
    progress: 0,
    notes: "",
    internalNotes: "",
    planYear: 2026,
    planMonth: 0,
    planDay: 1,
    dayIndex: 0,
    durationDays: 1,
    startTime: "10:00",
    endTime: "11:00",
    dueDate: "2026-01-01",
    assigneeIds: [],
    tags: [],
    localPaths: [],
    subtasks: [],
    createdBy: "user-1",
    itemType: "publication",
    ...overrides,
  };
}

describe("taskSaveFingerprint", () => {
  it("ignora sellos de workflow para comparar intentos", () => {
    const a = baseTask({ title: "A", productionChange: { by: "u", at: "1" } });
    const b = baseTask({ title: "A", productionChange: { by: "u", at: "2" } });
    expect(taskSaveFingerprint(a)).toBe(taskSaveFingerprint(b));
  });
});

describe("reconcileFailedTaskSave", () => {
  it("revierte la tarea editada al baseline sin tocar otras", () => {
    const baseline = baseTask({ title: "Original", status: "en_progreso" });
    const pending = baseTask({ title: "Falló", status: "completada" });
    const other = baseTask({ id: "task-2", title: "Otra" });
    const tasks = [other, pending];

    const next = reconcileFailedTaskSave(tasks, "task-1", pending, baseline);
    expect(next).toHaveLength(2);
    expect(next[0]).toBe(other);
    expect(next[1].title).toBe("Original");
    expect(next[1].status).toBe("en_progreso");
  });

  it("no revierte si hubo una edición concurrente distinta al intento fallido", () => {
    const baseline = baseTask({ title: "Original" });
    const pending = baseTask({ title: "Intento A" });
    const concurrent = baseTask({ title: "Intento B" });
    const next = reconcileFailedTaskSave([concurrent], "task-1", pending, baseline);
    expect(next[0].title).toBe("Intento B");
  });
});

describe("reconcileFailedTaskCreate", () => {
  it("elimina la tarea optimista si el guardado falló y el estado no cambió", () => {
    const pending = baseTask({ id: "new-task" });
    const kept = baseTask({ id: "task-2" });
    const next = reconcileFailedTaskCreate([pending, kept], "new-task", pending);
    expect(next).toEqual([kept]);
  });

  it("conserva la tarea si el usuario la modificó después del alta optimista", () => {
    const pending = baseTask({ id: "new-task", title: "Nueva" });
    const edited = baseTask({ id: "new-task", title: "Editada en pantalla" });
    const next = reconcileFailedTaskCreate([edited], "new-task", pending);
    expect(next).toHaveLength(1);
    expect(next[0].title).toBe("Editada en pantalla");
  });
});