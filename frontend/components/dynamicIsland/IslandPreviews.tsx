"use client";

import { AnimatePresence, motion } from "framer-motion";
import { BellRing, Clock, Loader2, Timer } from "lucide-react";
import { AvatarStack } from "@/components/ui/AvatarStack";
import type { NotificationItem, TaskItem } from "@/lib/types";
import type { MetaSyncProgress } from "@/lib/meta/metaSyncState";
import { ISLAND_COPY } from "@/lib/dynamicIsland/islandCompactCopy";
import { TASK_CROSSFADE } from "@/lib/dynamicIsland/islandContentVariants";
import { ISLAND_LAYOUT } from "@/lib/dynamicIsland/islandLayoutIds";
import type { NextTaskSummary } from "@/lib/dynamicIsland/islandNextTask";
import { ISLAND_CLOCK_PLACEHOLDER } from "@/lib/dynamicIsland/islandTaskToday";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { IslandAnimatedNumber } from "./IslandAnimatedNumber";
import { IslandTaskCountBadge } from "./IslandTaskCountBadge";

export function PreviewMetaSync({
  progress,
  metaIndex,
  textPrimary,
  progressPercent,
  progressTrack,
}: {
  progress: MetaSyncProgress;
  metaIndex: number;
  textPrimary: string;
  progressPercent: string;
  progressTrack: string;
}) {
  return (
    <div className="flex w-full min-w-0 flex-col gap-1.5 py-0.5">
      <div className="flex items-center gap-2 min-w-0">
        <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin text-[var(--ui-accent)]" />
        <span className={`text-[11px] font-bold truncate min-w-0 ${textPrimary}`}>
          Meta · {progress.currentClientName || "…"} ({metaIndex}/{progress.total})
        </span>
        <motion.span
          layoutId={ISLAND_LAYOUT.metaProgressPct}
          className={`ml-auto text-[10px] font-mono shrink-0 ${progressPercent}`}
        >
          <IslandAnimatedNumber value={progress.percent} suffix="%" />
        </motion.span>
      </div>
      <div className={`h-1.5 w-full rounded-full overflow-hidden ${progressTrack}`}>
        <motion.div
          layoutId={ISLAND_LAYOUT.metaProgressBar}
          layout
          className="h-full rounded-full bg-[var(--ui-accent)] shadow-[0_0_0_1px_rgba(0,0,0,0.12)]"
          initial={false}
          animate={{ width: `${progress.percent}%` }}
          transition={MOTION_SPRINGS.gentle}
        />
      </div>
    </div>
  );
}

export function PreviewNotificationActivity({
  notification,
  textPrimary,
  muted,
  notifBadge,
}: {
  notification: NotificationItem;
  textPrimary: string;
  muted: string;
  notifBadge: string;
}) {
  return (
    <div className="flex w-full min-w-0 items-center gap-2">
      <span
        className={`grid size-6 shrink-0 place-items-center rounded-full ${notifBadge}`}
        aria-hidden
      >
        <BellRing className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <p className={`truncate text-[11px] font-extrabold ${textPrimary}`}>
          {notification.title}
        </p>
        {notification.body ? (
          <p className={`truncate text-[10px] ${muted}`}>{notification.body}</p>
        ) : null}
      </div>
    </div>
  );
}

export function PreviewAgendaRotating({
  doneCount,
  total,
  countBadge,
  inset,
  textPrimary,
  assignees,
  task,
  nextTaskSummary,
  countdownChipClass,
  timeText,
  timeLabel,
  faint,
  reducedMotion,
}: {
  doneCount: number;
  total: number;
  countBadge: string;
  inset: string;
  textPrimary: string;
  assignees: Parameters<typeof AvatarStack>[0]["members"];
  task: TaskItem;
  nextTaskSummary?: NextTaskSummary | null;
  countdownChipClass?: string;
  timeText: string;
  timeLabel: string;
  faint: string;
  reducedMotion: boolean;
}) {
  const showImminentCountdown = Boolean(nextTaskSummary?.isImminent && countdownChipClass);

  return (
    <div className="flex w-full min-w-0 items-center gap-1.5 sm:gap-2">
      <IslandTaskCountBadge
        doneCount={doneCount}
        total={total}
        badgeClass={countBadge}
        variant="pending"
      />
      <div
        className={`relative flex min-h-[1.625rem] min-w-0 flex-1 items-center overflow-hidden rounded-xl px-2 py-1 ${inset}`}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={task.id}
            initial={
              reducedMotion ? false : { opacity: 0, y: 5, filter: "blur(5px)" }
            }
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={
              reducedMotion ? undefined : { opacity: 0, y: -5, filter: "blur(5px)" }
            }
            transition={reducedMotion ? { duration: 0 } : TASK_CROSSFADE}
            className="flex w-full min-w-0 items-center gap-2 will-change-[transform,opacity,filter]"
          >
            {assignees.length > 0 && <AvatarStack members={assignees} max={2} size="xs" />}
            {task.startTime && (
              <span className={`text-[10px] font-mono font-bold tabular-nums shrink-0 ${timeText}`}>
                {task.startTime}
              </span>
            )}
            <span className={`text-[11px] sm:text-xs font-extrabold truncate min-w-0 ${textPrimary}`}>
              {task.title}
            </span>
          </motion.div>
        </AnimatePresence>
      </div>
      {showImminentCountdown && nextTaskSummary ? (
        <span
          className={`hidden sm:inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9.5px] font-mono font-bold tabular-nums shrink-0 ${countdownChipClass}`}
          title={nextTaskSummary.detailLabel}
        >
          <Timer className="size-2.5" aria-hidden />
          {nextTaskSummary.shortLabel}
        </span>
      ) : (
        <span
          className={`hidden sm:inline-flex items-center gap-1 text-[10px] font-mono font-bold tabular-nums shrink-0 min-w-[2.75rem] justify-end ${faint}`}
        >
          <Clock className="w-2.5 h-2.5" />
          {timeLabel}
        </span>
      )}
    </div>
  );
}

export function PreviewAllDone({
  doneCount,
  total,
  countBadge,
  dateLabel,
  textPrimary,
  muted,
  faint,
  timeLabel,
}: {
  doneCount: number;
  total: number;
  countBadge: string;
  dateLabel: string;
  textPrimary: string;
  muted: string;
  faint: string;
  timeLabel: string;
}) {
  return (
    <div className="flex w-full min-w-0 items-center gap-1.5 overflow-hidden text-xs">
      <IslandTaskCountBadge
        doneCount={doneCount}
        total={total}
        badgeClass={countBadge}
        variant="done"
      />
      <span className={`min-w-0 truncate font-bold ${textPrimary}`}>
        <span className="hidden sm:inline">Hoy </span>
        {dateLabel}
      </span>
      <span className={`min-w-0 truncate ${muted}`}>· {ISLAND_COPY.allDone}</span>
      <span className={`ml-auto hidden min-w-[2.75rem] shrink-0 items-center justify-end gap-1 font-mono text-[10px] tabular-nums sm:inline-flex ${faint}`}>
        <Clock className="w-2.5 h-2.5" />
        {timeLabel}
      </span>
    </div>
  );
}

export function PreviewRest({
  dateLabel,
  textPrimary,
  muted,
  faint,
  timeLabel,
  isBusy,
  timeReady,
}: {
  dateLabel: string;
  textPrimary: string;
  muted: string;
  faint: string;
  timeLabel: string;
  isBusy: boolean;
  /** false hasta post-mount: evita parpadeo del estado ocupado vs libre. */
  timeReady: boolean;
}) {
  const statusLabel = isBusy ? ISLAND_COPY.onCall : ISLAND_COPY.dayFree;
  const displayTime = timeReady ? timeLabel : ISLAND_CLOCK_PLACEHOLDER;

  return (
    <div className="flex w-full min-w-0 items-center gap-1.5 overflow-hidden text-xs">
      <span className="size-2 shrink-0 rounded-full bg-[var(--ui-accent)]" />
      <span className={`shrink-0 font-bold ${textPrimary}`}>
        <span className="hidden sm:inline">Hoy </span>
        {dateLabel}
      </span>
      <span className={`min-w-0 truncate ${muted}`}>· {statusLabel}</span>
      <span className={`ml-auto hidden min-w-[2.75rem] shrink-0 items-center justify-end gap-1 font-mono text-[10px] tabular-nums sm:inline-flex ${faint}`}>
        <Clock className="w-2.5 h-2.5" />
        {displayTime}
      </span>
    </div>
  );
}