"use client";

import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { AlertTriangle, Check, Radio } from "lucide-react";
import { AGENDA_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { preloadSectionJs } from "@/lib/sectionPreload";
import { IslandQuickActions } from "./IslandQuickActions";
import { IslandSpotifyChip } from "./IslandSpotifyChip";
import { IslandWeatherIcon } from "./IslandWeatherIcon";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import {
  PreviewAgendaRotating,
  PreviewAllDone,
  PreviewMetaSync,
  PreviewNotificationActivity,
  PreviewRest,
} from "./IslandPreviews";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  ui: IslandUi;
  state: UseIslandStateReturn;
  contentVariants: ReturnType<
    typeof import("@/lib/dynamicIsland/islandContentVariants").islandContentVariants
  >;
  timeReady: boolean;
  hideInlineSpotify?: boolean;
};

export function IslandCompact({
  ui,
  state,
  contentVariants,
  timeReady,
  hideInlineSpotify = false,
}: Props) {
  const router = useRouter();
  const {
    textPrimary,
    muted,
    faint,
    ghost,
    inset,
    progressTrack,
    progressPercent,
    countBadge,
    notifBadge,
    countdownChip,
    timeText,
    focusRing,
  } = ui;

  const {
    metaSync,
    spotify,
    apiActivity,
    metaRunning,
    metaDone,
    progress,
    metaIndex,
    showMetaSyncControl,
    metaSyncBusy,
    hasTasks,
    incompleteCount,
    allCompleteToday,
    rotatingTask,
    rotatingAssignees,
    nextTaskSummary,
    doneCount,
    myTodayTasks,
    dateLabel,
    timeLabel,
    reducedMotion,
    isBusy,
    incomingNotification,
    notificationActivityActive,
    dismissIncomingNotification,
    markNotificationRead,
    openNotificationsDrawer,
    toggleAgenda,
    toggleSpotify,
    setMode,
    showAgendaUnseenDot,
    expandedMode,
  } = state;

  const apiWorking =
    !metaRunning && !metaDone && !notificationActivityActive && apiActivity.inFlight > 0;

  const apiNodeDotColor =
    apiActivity.activeNode === "meta"
      ? "#38bdf8"
      : apiActivity.activeNode === "web"
        ? "#46bfa6"
        : apiActivity.activeNode === "sync"
          ? "#fc995c"
          : apiActivity.activeNode === "auth"
            ? "#f59e0b"
            : "#a689ff";

  const handleNotificationBannerTap = () => {
    if (!incomingNotification) return;
    const targetHref = incomingNotification.href;
    markNotificationRead(incomingNotification.id);
    dismissIncomingNotification();
    if (targetHref) {
      preloadSectionJs(targetHref);
      router.push(targetHref);
    } else {
      openNotificationsDrawer();
    }
  };

  const compactPreview =
    metaRunning && progress ? (
      <PreviewMetaSync
        progress={progress}
        metaIndex={metaIndex}
        textPrimary={textPrimary}
        progressPercent={progressPercent}
        progressTrack={progressTrack}
      />
    ) : metaDone && progress ? (
      progress.status === "error" ? (
        <span
          className="flex min-w-0 items-center gap-2 text-[11px] font-bold text-rose-400"
          title={progress.errorSummary || "Error en sincronización de Meta"}
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            {progress.tokenExpired
              ? "Meta · Token vencido"
              : progress.unconfigured
                ? "Meta · Sin token"
                : progress.errorSummary
                  ? `Meta · ${progress.errorSummary}`
                  : "Meta · Error"}
          </span>
        </span>
      ) : progress.partial ? (
        <span
          className="flex min-w-0 items-center gap-2 text-[11px] font-bold text-amber-400"
          title={progress.errorSummary || `${progress.succeededCount} actualizados · ${progress.failedCount} con error`}
        >
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">
            Meta · {progress.succeededCount} ok · {progress.failedCount} error
          </span>
        </span>
      ) : (
        <span className="flex items-center gap-2 text-[11px] font-bold text-[#4ADE80]">
          <Check className="h-3.5 w-3.5" />
          Meta · {progress.succeededCount}/{progress.total}
        </span>
      )
    ) : notificationActivityActive && incomingNotification ? (
      <PreviewNotificationActivity
        notification={incomingNotification}
        textPrimary={textPrimary}
        muted={muted}
        notifBadge={notifBadge}
      />
    ) : apiWorking ? (
      <span className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
        <span
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider"
          style={{
            backgroundColor: `color-mix(in srgb, ${apiNodeDotColor} 20%, transparent)`,
            color: apiNodeDotColor,
          }}
        >
          <span
            className="size-1.5 rounded-full animate-ping"
            style={{ backgroundColor: apiNodeDotColor }}
            aria-hidden
          />
          <Radio className="size-3 shrink-0" aria-hidden />
          {apiActivity.inFlight > 1 ? (
            <span className="tabular-nums">{apiActivity.inFlight}</span>
          ) : null}
        </span>
        <span className={`min-w-0 flex-1 truncate text-[11.5px] font-bold ${textPrimary}`}>
          {apiActivity.label}
        </span>
      </span>
    ) : hasTasks && incompleteCount > 0 && rotatingTask ? (
      <PreviewAgendaRotating
        doneCount={doneCount}
        total={myTodayTasks.length}
        countBadge={countBadge}
        inset={inset}
        textPrimary={textPrimary}
        assignees={rotatingAssignees}
        task={rotatingTask}
        nextTaskSummary={nextTaskSummary}
        countdownChipClass={
          nextTaskSummary ? countdownChip(nextTaskSummary.isImminent) : undefined
        }
        timeText={timeText}
        timeLabel={timeLabel}
        faint={faint}
        reducedMotion={Boolean(reducedMotion)}
      />
    ) : allCompleteToday ? (
      <PreviewAllDone
        doneCount={doneCount}
        total={myTodayTasks.length}
        countBadge={countBadge}
        dateLabel={dateLabel}
        textPrimary={textPrimary}
        muted={muted}
        faint={faint}
        timeLabel={timeLabel}
      />
    ) : (
      <PreviewRest
        dateLabel={dateLabel}
        textPrimary={textPrimary}
        muted={muted}
        faint={faint}
        timeLabel={timeLabel}
        isBusy={isBusy}
        timeReady={timeReady}
      />
    );

  return (
    <motion.div data-tour="island"
      key="compact"
      variants={contentVariants}
      initial="enter"
      animate="center"
      exit="exit"
      className="flex h-11 w-full min-w-0 items-center gap-1.5 px-2.5 sm:px-3"
    >
      {metaRunning || metaDone ? (
        <div
          className={`flex h-full min-w-0 flex-1 items-center gap-2 text-left ${textPrimary}`}
        >
          <div className="flex min-w-0 flex-1 items-center">{compactPreview}</div>
        </div>
      ) : notificationActivityActive && incomingNotification ? (
        <motion.button
          type="button"
          data-island-direct-trigger
          onClick={handleNotificationBannerTap}
          aria-label={`Abrir aviso: ${incomingNotification.title}`}
          whileHover={reducedMotion ? undefined : { scale: 1.01 }}
          whileTap={reducedMotion ? undefined : { scale: 0.985 }}
          transition={MOTION_SPRINGS.gentle}
          className={`flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-full text-left touch-manipulation ${textPrimary} ${focusRing}`}
        >
          <span className="flex min-w-0 flex-1 items-center">{compactPreview}</span>
        </motion.button>
      ) : apiWorking ? (
        <motion.button
          type="button"
          data-island-direct-trigger
          onClick={() => setMode("api")}
          aria-label={`Ver actividad: ${apiActivity.label}`}
          title="Ver APIs y base de datos en vivo"
          whileHover={reducedMotion ? undefined : { scale: 1.012 }}
          whileTap={reducedMotion ? undefined : { scale: 0.985 }}
          transition={MOTION_SPRINGS.gentle}
          className={`flex h-full min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-2 overflow-hidden rounded-full pl-1 text-left touch-manipulation ${textPrimary} ${focusRing}`}
        >
          {compactPreview}
        </motion.button>
      ) : (
        <motion.button
          type="button"
          onClick={toggleAgenda}
          aria-expanded={expandedMode === "agenda"}
          aria-controls={AGENDA_PANEL_ID}
          aria-label="Abrir agenda de hoy"
          title="Agenda de hoy"
          whileHover={reducedMotion ? undefined : { scale: 1.012 }}
          whileTap={reducedMotion ? undefined : { scale: 0.985 }}
          transition={MOTION_SPRINGS.gentle}
          className={`relative flex h-full min-h-9 min-w-0 flex-1 cursor-pointer items-center gap-2 overflow-hidden rounded-full pl-1 text-left touch-manipulation ${textPrimary} ${focusRing}`}
        >
          <span className="flex min-w-0 flex-1 items-center overflow-hidden">{compactPreview}</span>
          {showAgendaUnseenDot ? (
            <span
              className="absolute left-0.5 top-1.5 size-2 rounded-full bg-amber-400 shadow-[0_0_0_1.5px_rgba(0,0,0,0.35)]"
              aria-hidden
            />
          ) : null}
        </motion.button>
      )}
      <IslandWeatherIcon className={textPrimary} />
      {spotify && !hideInlineSpotify ? (
        <>
          <span aria-hidden className={`h-5 w-px shrink-0 ${progressTrack}`} />
          <span data-island-direct-trigger className="inline-flex shrink-0">
            <IslandSpotifyChip
              spotify={spotify}
              onClick={toggleSpotify}
              focusRing={focusRing}
              variant={spotify.media.playing ? "inline" : "compact"}
              reducedMotion={Boolean(reducedMotion)}
            />
          </span>
        </>
      ) : null}
      <span aria-hidden className={`h-5 w-px shrink-0 ${progressTrack}`} />
      <IslandQuickActions ui={ui} state={state} size="compact" />
    </motion.div>
  );
}
