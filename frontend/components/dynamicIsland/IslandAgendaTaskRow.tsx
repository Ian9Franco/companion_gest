"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import type { Client, TaskItem } from "@/lib/types";
import { formatTaskTimeWindow } from "@/lib/dynamicIsland/islandNextTask";
import { LIST_ITEM_VARIANTS, MOTION_SPRINGS } from "@/lib/motion/presets";
import { preloadSectionJs } from "@/lib/sectionPreload";

const NAV_ANIM_MS = 200;

type Props = {
  task: TaskItem;
  client?: Client;
  accentColor: string;
  focusRing: string;
  textPrimary: string;
  muted: string;
  rowSurface: string;
  rowSurfaceHover: string;
  reducedMotion: boolean;
  onCollapseIsland: () => void;
};

export function IslandAgendaTaskRow({
  task,
  client,
  accentColor,
  focusRing,
  textPrimary,
  muted,
  rowSurface,
  rowSurfaceHover,
  reducedMotion,
  onCollapseIsland,
}: Props) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [navigating, setNavigating] = useState(false);
  const href = `/tasks?task=${encodeURIComponent(task.id)}`;
  const isDone = task.status === "completada";
  const timeWindow = formatTaskTimeWindow(task);

  const goToTask = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey ||
        e.button !== 0
      ) {
        return;
      }
      e.preventDefault();
      if (navigating) return;
      setNavigating(true);
      const runNav = () => {
        onCollapseIsland();
        preloadSectionJs(href);
        startTransition(() => {
          router.push(href);
        });
      };
      if (reducedMotion) {
        runNav();
        return;
      }
      window.setTimeout(runNav, NAV_ANIM_MS);
    },
    [href, navigating, onCollapseIsland, reducedMotion, router, startTransition],
  );

  return (
    <motion.li variants={LIST_ITEM_VARIANTS} layout="position">
      <motion.div
        animate={
          navigating && !reducedMotion
            ? { opacity: 0.35, x: 14, scale: 0.97, filter: "blur(1px)" }
            : { opacity: 1, x: 0, scale: 1, filter: "blur(0px)" }
        }
        transition={
          reducedMotion ? { duration: 0 } : { ...MOTION_SPRINGS.snappy, duration: 0.2 }
        }
      >
        <motion.div
          whileHover={
            reducedMotion || navigating
              ? undefined
              : { scale: 1.012, y: -1 }
          }
          whileTap={reducedMotion || navigating ? undefined : { scale: 0.985 }}
          transition={MOTION_SPRINGS.gentle}
        >
          <Link
            href={href}
            onClick={goToTask}
            aria-label={`Ir a la tarea ${task.title}`}
            data-section-link=""
            prefetch={false}
            className={`group block cursor-pointer rounded-[1.125rem] px-3.5 py-3 touch-manipulation transition-[background-color,box-shadow] duration-200 ${rowSurface} ${rowSurfaceHover} ${focusRing} ${
              navigating ? "pointer-events-none" : ""
            }`}
          >
            <div className="min-w-0">
              <p
                className={`truncate text-xs font-bold ${textPrimary} transition-opacity duration-150 group-hover:opacity-100 ${
                  isDone ? "line-through opacity-55" : "opacity-95"
                }`}
              >
                {task.title}
              </p>
              <p
                className={`mt-0.5 flex items-center gap-1.5 truncate text-[10px] ${muted}`}
              >
                <span
                  className="size-2 shrink-0 rounded-full shadow-[0_0_0_1px_rgba(0,0,0,0.2)] transition-transform duration-200 group-hover:scale-110"
                  style={{ backgroundColor: accentColor }}
                />
                <span className="truncate">{client?.name ?? "Interna"}</span>
                {timeWindow ? (
                  <span className="ml-auto shrink-0 font-mono text-[10px] font-semibold tabular-nums opacity-90">
                    {timeWindow}
                  </span>
                ) : null}
              </p>
            </div>
          </Link>
        </motion.div>
      </motion.div>
    </motion.li>
  );
}