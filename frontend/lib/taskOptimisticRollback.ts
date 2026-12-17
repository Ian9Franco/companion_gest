import type { TaskItem } from "@/lib/types";

/** Snapshot estable para saber si el estado local sigue siendo el intento fallido. */
export function taskSaveFingerprint(task: TaskItem): string {
  const copy = { ...task };
  delete (copy as { productionChange?: unknown }).productionChange;
  delete (copy as { publicationChange?: unknown }).publicationChange;
  return JSON.stringify(copy);
}

/** Restaura `baseline` solo si la fila local sigue igual al intento `pending`. */
export function reconcileFailedTaskSave(
  tasks: TaskItem[],
  taskId: string,
  pending: TaskItem,
  baseline: TaskItem
): TaskItem[] {
  const pendingKey = taskSaveFingerprint(pending);
  return tasks.map((row) => {
    if (row.id !== taskId) return row;
    if (taskSaveFingerprint(row) !== pendingKey) return row;
    return baseline;
  });
}

/** Quita la tarea si el alta optimista falló y nadie la tocó desde entonces. */
export function reconcileFailedTaskCreate(
  tasks: TaskItem[],
  taskId: string,
  pending: TaskItem
): TaskItem[] {
  const pendingKey = taskSaveFingerprint(pending);
  return tasks.filter(
    (row) => row.id !== taskId || taskSaveFingerprint(row) !== pendingKey
  );
}