import type { TaskItem } from "@/lib/types";

type DeleteActor = { id: string; appRole?: "admin" | "member" } | null | undefined;

/** Solo el creador (o un admin del workspace) puede eliminar una tarea/entrada del planificador. */
export function canDeleteTask(
  task: Pick<TaskItem, "createdBy">,
  actor: DeleteActor
): boolean {
  if (!actor?.id) return false;
  if (task.createdBy === actor.id) return true;
  return actor.appRole === "admin";
}