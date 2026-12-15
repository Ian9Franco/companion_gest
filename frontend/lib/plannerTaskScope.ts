import type { Client, TaskItem } from "@/lib/types";
import { isTaskUnassigned } from "@/lib/taskAssignees";

export interface PlannerTaskScopeInput {
  selectedClientId: string;
  isAllClients: boolean;
  selectedClient: Client | undefined;
  archivedClientIds: Set<string>;
  onlyUnassigned: boolean;
  onlyMine?: boolean;
  currentUserId?: string | null;
}

/** Publicaciones y notas internas visibles en el planificador (sin tareas operativas sueltas). */
export function filterPlannerScopedTasks(
  tasks: TaskItem[],
  scope: PlannerTaskScopeInput
): TaskItem[] {
  const {
    selectedClientId,
    isAllClients,
    selectedClient,
    archivedClientIds,
    onlyUnassigned,
    onlyMine,
    currentUserId,
  } = scope;

  return tasks.filter((t) => {
    if (t.status === "finalizada") return false;
    if (t.itemType === "task" && !t.tags?.includes("nota_interna")) return false;
    if (t.clientId && archivedClientIds.has(t.clientId)) return false;
    const matchClient = !selectedClientId
      ? false
      : isAllClients
        ? true
        : Boolean(selectedClient && t.clientId === selectedClient.id);
    const matchAssignee = onlyMine && currentUserId
      ? t.assigneeIds.includes(currentUserId)
      : !onlyUnassigned || isTaskUnassigned(t.assigneeIds);
    return matchClient && matchAssignee;
  });
}

export function filterPlannerMonthTasks(
  tasks: TaskItem[],
  month: number,
  year: number
): TaskItem[] {
  return tasks.filter((t) => t.planMonth === month && t.planYear === year);
}