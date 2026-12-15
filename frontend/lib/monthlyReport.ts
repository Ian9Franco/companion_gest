import type { TaskItem, TaskStatus } from "@/lib/types";

/** Estados que entran al informe PDF del cliente (planificador y ficha 360). */
export const MONTHLY_PDF_TASK_STATUSES: TaskStatus[] = ["completada", "planificada"];

export function taskIncludedInMonthlyPdf(task: Pick<TaskItem, "status">): boolean {
  return MONTHLY_PDF_TASK_STATUSES.includes(task.status);
}

export function filterTasksForMonthlyPdf<T extends Pick<TaskItem, "status">>(tasks: T[]): T[] {
  return tasks.filter(taskIncludedInMonthlyPdf);
}