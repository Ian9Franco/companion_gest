import type { TaskItem } from "@/lib/types";

/** Valor de filtro por integrante en dashboard cuando se listan tareas sin responsable. */
export const UNASSIGNED_MEMBER_FILTER = "unassigned" as const;

export type DashboardMemberFilter = string | "all" | typeof UNASSIGNED_MEMBER_FILTER;

export type TaskAssigneeScope = "mine" | "team" | "unassigned";

export const TASK_ASSIGNEE_QUERY = "assignee";

export function isTaskUnassigned(assigneeIds: string[]): boolean {
  return assigneeIds.length === 0;
}

export function parseTaskAssigneeScope(
  value: string | null | undefined
): TaskAssigneeScope | null {
  if (value === "unassigned" || value === "mine" || value === "team") return value;
  return null;
}

export function isPlannerPublication(task: TaskItem): boolean {
  return (task.itemType ?? "publication") !== "task";
}

export function isActiveOpenTask(
  task: TaskItem,
  archivedClientIds: Set<string>
): boolean {
  if (task.status === "finalizada" || task.status === "completada" || task.status === "descartada") {
    return false;
  }
  if (task.clientId && archivedClientIds.has(task.clientId)) return false;
  return true;
}

export function countUnassignedActiveTasks(
  tasks: TaskItem[],
  archivedClientIds: Set<string>
): number {
  return tasks.filter(
    (t) => isActiveOpenTask(t, archivedClientIds) && isTaskUnassigned(t.assigneeIds)
  ).length;
}