"use client";

import { motion } from "framer-motion";
import type { TaskItem } from "@/lib/types";
import { islandDragHandle } from "@/lib/dynamicIsland/islandGlass";
import type { IslandUi } from "./islandUiClasses";

export function IslandPeekAgenda({
  ui,
  incompleteCount,
  doneCount,
  total,
  incompleteTasks,
  onOpenAgenda,
  contentVariants,
}: {
  ui: IslandUi;
  incompleteCount: number;
  doneCount: number;
  total: number;
  incompleteTasks: TaskItem[];
  onOpenAgenda: () => void;
  contentVariants: ReturnType<typeof import("@/lib/dynamicIsland/islandContentVariants").islandContentVariants>;
}) {
  const { textPrimary, muted, inset } = ui;

  return (
    <motion.div
      key="peek-agenda"
      variants={contentVariants}
      initial="enter"
      animate="center"
      exit="exit"
      className="flex min-w-0 flex-col px-3.5 pb-3.5 pt-2"
    >
      <span
        className={`mx-auto mb-2 h-1 w-8 rounded-full ${islandDragHandle(ui.tone)}`}
        aria-hidden
      />
      <button
        type="button"
        className="cursor-pointer space-y-2 text-left w-full"
        onClick={onOpenAgenda}
      >
        <div className="pointer-events-none flex items-center justify-between gap-2">
          <p className={`text-[11px] font-extrabold uppercase tracking-wider ${textPrimary}`}>
            Hoy · {incompleteCount} pendiente{incompleteCount === 1 ? "" : "s"}
          </p>
          <span className={`font-mono text-[10px] tabular-nums ${muted}`}>
            {doneCount}/{total}
          </span>
        </div>
        <div className="pointer-events-none space-y-1.5">
          {incompleteTasks.slice(0, 3).map((task) => (
            <div
              key={task.id}
              className={`flex items-center gap-2 rounded-xl px-3 py-2 ${inset}`}
            >
              {task.startTime ? (
                <span className={`shrink-0 font-mono text-[10px] font-bold tabular-nums ${muted}`}>
                  {task.startTime}
                </span>
              ) : null}
              <span className={`min-w-0 flex-1 truncate text-xs font-bold ${textPrimary}`}>
                {task.title}
              </span>
              <span className="size-1.5 shrink-0 rounded-full bg-[var(--ui-accent)]" />
            </div>
          ))}
        </div>
        <p className={`pointer-events-none text-center text-[10px] ${muted}`}>
          Clic para abrir tu agenda
        </p>
      </button>
    </motion.div>
  );
}