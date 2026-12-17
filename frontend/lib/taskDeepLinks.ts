import type { TaskItem } from "@/lib/types";

export function buildTasksDeepLink(taskId: string): string {
  return `/tasks?task=${encodeURIComponent(taskId)}`;
}

export function buildPlannerTaskDeepLink(task: Pick<TaskItem, "id" | "clientId" | "planYear" | "planMonth" | "planDay">): string {
  const params = new URLSearchParams();
  params.set("task", task.id);
  params.set("client", task.clientId || "all");
  if (Number.isFinite(task.planYear)) params.set("year", String(task.planYear));
  if (Number.isFinite(task.planMonth)) params.set("month", String(task.planMonth));
  if (Number.isFinite(task.planDay)) params.set("day", String(task.planDay));
  return `/planner?${params.toString()}`;
}