"use client";

import { UserCheck } from "lucide-react";
import { useAppStore } from "@/lib/store";

export function canTakeTask(
  assigneeIds: string[],
  currentUserId: string | null | undefined
): boolean {
  if (!currentUserId) return false;
  return assigneeIds.length === 0 || !assigneeIds.includes(currentUserId);
}

export function TakeTaskButton({
  taskId,
  assigneeIds,
  className = "",
  size = "default",
}: {
  taskId: string;
  assigneeIds: string[];
  className?: string;
  size?: "default" | "compact";
}) {
  const { currentUser, assignTaskTo } = useAppStore();
  if (!canTakeTask(assigneeIds, currentUser?.id)) return null;

  const onTake = () => {
    if (!currentUser) return;
    assignTaskTo(taskId, currentUser.id);
  };

  const base =
    size === "compact"
      ? "inline-flex items-center gap-1 rounded-full bg-[#141413] text-white px-2.5 py-1 text-[10px] font-bold cursor-pointer hover:bg-[#2A2A28] shrink-0"
      : "inline-flex items-center gap-1.5 rounded-full bg-[#141413] text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer hover:bg-[#2A2A28]";

  return (
    <button
      type="button"
      onClick={onTake}
      title="Asignarme esta tarea"
      className={`${base} ${className}`}
    >
      <UserCheck className={size === "compact" ? "w-3 h-3" : "w-3.5 h-3.5"} />
      <span>Tomar</span>
    </button>
  );
}