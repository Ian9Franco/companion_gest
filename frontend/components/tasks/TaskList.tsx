"use client";

import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import type { Client, TaskItem, TaskStatus, TeamMember } from "@/lib/types";
import { TaskCard } from "./TaskColumn";
import { useSmoothWheelScroll } from "@/lib/motion/useSmoothWheelScroll";
import type { PresencePeer } from "@/lib/supabase/useWorkspacePresence";

const PAGE_SIZE = 20;

export function TaskList({
  tasks, groupByClient, clientById, memberById, currentUserId, taskReads,
  openTaskId, requestedTask, requestedComment, taskEditors, onToggleOpen, onStatus, onToggleSubtask,
}: {
  tasks: TaskItem[];
  groupByClient: boolean;
  clientById: Map<string, Client>;
  memberById: Map<string, TeamMember>;
  currentUserId: string | null;
  taskReads: Record<string, string[]>;
  openTaskId: string;
  requestedTask: string;
  requestedComment: string;
  taskEditors?: Record<string, PresencePeer>;
  onToggleOpen: (id: string) => void;
  onStatus: (id: string, status: TaskStatus) => void;
  onToggleSubtask: (id: string, subtaskId: string) => void;
}) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const list = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  useSmoothWheelScroll(list);
  const hasMore = tasks.length > limit;
  const groups = useMemo(() => {
    const named = new Map<string, TaskItem[]>();
    for (const task of tasks) {
      const key = groupByClient ? task.clientId : "";
      const group = named.get(key);
      if (group) group.push(task);
      else named.set(key, [task]);
    }
    const label = (id: string) => clientById.get(id)?.name ?? "Tareas internas";
    const ordered = [...named].map(([id, items]) => ({ id, label: label(id), items }));
    ordered.sort((a, b) => a.label.localeCompare(b.label, "es"));
    if (requestedTask) {
      const containing = ordered.findIndex((group) => group.items.some((task) => task.id === requestedTask));
      if (containing >= 0) {
        const [group] = ordered.splice(containing, 1);
        const index = group.items.findIndex((task) => task.id === requestedTask);
        group.items.unshift(...group.items.splice(index, 1));
        ordered.unshift(group);
      }
    }
    return ordered;
  }, [tasks, clientById, groupByClient, requestedTask]);

  function loadMore() {
    startTransition(() => setLimit((previous) => previous + PAGE_SIZE));
  }

  useEffect(() => {
    const trigger = more.current;
    if (!hasMore || !trigger || typeof IntersectionObserver === "undefined") return;
    const isMobile = window.matchMedia("(max-width: 1023px)").matches;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      loadMore();
    }, { root: isMobile ? null : list.current, rootMargin: "80px" });
    observer.observe(trigger);
    return () => observer.disconnect();
  }, [hasMore, limit]);

  let left = limit;
  return (
    <div ref={list} tabIndex={0} aria-label={groupByClient ? "Tareas por cliente" : "Lista de tareas"}
      className="min-w-0 space-y-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-y-contain lg:pr-1">
      {groups.map((group) => {
        if (left <= 0) return null;
        const visible = group.items.slice(0, left);
        left -= visible.length;
        return (
          <section key={group.id} className="min-w-0 space-y-2">
            {groupByClient && (
              <h2 className="flex items-center gap-2 text-sm font-bold">
                <span className="min-w-0 break-words">{group.label}</span>
                <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[11px]">{group.items.length}</span>
              </h2>
            )}
            <div className="space-y-2 min-w-0">
              {visible.map((task) => {
                const readIds = taskReads[task.id] ?? [];
                return (
                  <TaskCard
                    key={task.id}
                    compact
                    variant="row"
                    task={task}
                    client={clientById.get(task.clientId)}
                    taskMembers={task.assigneeIds.flatMap((id) => {
                      const member = memberById.get(id);
                      return member ? [member] : [];
                    })}
                    readIds={readIds}
                    unread={currentUserId !== null && !readIds.includes(currentUserId)}
                    open={openTaskId === task.id}
                    highlightComment={requestedTask === task.id ? requestedComment : ""}
                    editor={taskEditors?.[task.id] ?? null}
                    enterIndex={null}
                    onToggleOpen={onToggleOpen}
                    onStatus={onStatus}
                    onToggleSubtask={onToggleSubtask}
                  />
                );
              })}
            </div>
          </section>
        );
      })}
      {hasMore && (
        <button type="button" ref={more} onClick={loadMore}
          className="w-full rounded-xl border border-[#E6E2D8] bg-white p-2 text-sm font-bold">
          Cargar más tareas ({tasks.length - limit})
        </button>
      )}
    </div>
  );
}
