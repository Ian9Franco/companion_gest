"use client";

import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Bell,
  Check,
  History,
  LayoutGrid,
  Moon,
  Sun,
  Sunset,
} from "lucide-react";
import { AGENDA_PANEL_ID, MENU_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { preloadSectionJs } from "@/lib/sectionPreload";
import { IslandSpotifyChip } from "./IslandSpotifyChip";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { IslandMetaSyncButton } from "./IslandMetaSyncButton";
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
};

export function IslandCompact({ ui, state, contentVariants, timeReady }: Props) {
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
    themePreference,
    resolvedTheme,
    cycleTheme,
    unreadNotifications,
    incomingNotification,
    notificationActivityActive,
    dismissIncomingNotification,
    markNotificationRead,
    openNotificationsDrawer,
    openHistoryDrawer,
    toggleAgenda,
    toggleSpotify,
    toggleMenu,
    showAgendaUnseenDot,
    expandedMode,
  } = state;

  const ThemeIcon =
    resolvedTheme === "night" ? Moon : resolvedTheme === "afternoon" ? Sunset : Sun;

  const themeTitle = `Tema: ${
    themePreference === "auto"
      ? `Automático (${
          resolvedTheme === "morning"
            ? "Mañana"
            : resolvedTheme === "afternoon"
              ? "Tarde"
              : "Noche"
        })`
      : themePreference === "morning"
        ? "Mañana"
        : themePreference === "afternoon"
          ? "Tarde"
          : "Noche"
  }`;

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
      <span className="flex items-center gap-2 text-[11px] font-bold text-[#4ADE80]">
        <Check className="h-3.5 w-3.5" />
        Meta · {progress.succeededCount}/{progress.total}
      </span>
    ) : notificationActivityActive && incomingNotification ? (
      <PreviewNotificationActivity
        notification={incomingNotification}
        textPrimary={textPrimary}
        muted={muted}
        notifBadge={notifBadge}
      />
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
    <motion.div
      key="compact"
      variants={contentVariants}
      initial="enter"
      animate="center"
      exit="exit"
      className="flex h-11 w-full min-w-0 items-center gap-1 px-1.5 sm:gap-1.5 sm:px-2.5"
    >
      {showMetaSyncControl && metaSync ? (
        <IslandMetaSyncButton
          metaSync={metaSync}
          ghost={ghost}
          disabled={metaSyncBusy}
          compact
        />
      ) : null}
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
          className={`relative flex h-full min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-full pl-1.5 text-left touch-manipulation ${textPrimary} ${focusRing}`}
        >
          <span className="flex min-w-0 flex-1 items-center">{compactPreview}</span>
          {showAgendaUnseenDot ? (
            <span
              className="absolute left-0.5 top-1.5 size-2 rounded-full bg-amber-400 shadow-[0_0_0_1.5px_rgba(0,0,0,0.35)]"
              aria-hidden
            />
          ) : null}
        </motion.button>
      )}
      {spotify ? (
        <>
          <span aria-hidden className={`h-5 w-px shrink-0 ${progressTrack}`} />
          <span data-island-direct-trigger className="inline-flex shrink-0">
            <IslandSpotifyChip
              spotify={spotify}
              onClick={toggleSpotify}
              focusRing={focusRing}
              variant="compact"
              reducedMotion={Boolean(reducedMotion)}
            />
          </span>
        </>
      ) : null}
      <span aria-hidden className={`h-5 w-px shrink-0 ${progressTrack}`} />
      <motion.button
        type="button"
        data-island-direct-trigger
        onClick={openNotificationsDrawer}
        aria-label={
          unreadNotifications > 0
            ? `Notificaciones sin leer: ${unreadNotifications}`
            : "Centro de notificaciones"
        }
        title="Notificaciones"
        whileHover={reducedMotion ? undefined : { scale: 1.05 }}
        whileTap={reducedMotion ? undefined : { scale: 0.94 }}
        transition={MOTION_SPRINGS.gentle}
        className={`relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full touch-manipulation max-lg:min-h-11 max-lg:min-w-11 lg:size-8 ${ghost} ${focusRing}`}
      >
        <Bell className="size-4 lg:size-3.5" aria-hidden />
        {unreadNotifications > 0 ? (
          <span
            aria-hidden
            className={`pointer-events-none absolute right-0.5 top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9.5px] font-extrabold tabular-nums lg:-right-0.5 lg:-top-0.5 ${notifBadge}`}
          >
            {unreadNotifications > 9 ? "9+" : unreadNotifications}
          </span>
        ) : null}
      </motion.button>
      <motion.button
        type="button"
        data-island-direct-trigger
        onClick={cycleTheme}
        aria-label={themeTitle}
        title={themeTitle}
        whileHover={reducedMotion ? undefined : { scale: 1.05 }}
        whileTap={reducedMotion ? undefined : { scale: 0.94 }}
        transition={MOTION_SPRINGS.gentle}
        className={`hidden size-8 shrink-0 cursor-pointer items-center justify-center rounded-full touch-manipulation lg:inline-flex ${ghost} ${focusRing}`}
      >
        <ThemeIcon className="size-3.5" aria-hidden />
      </motion.button>
      <motion.button
        type="button"
        data-island-direct-trigger
        onClick={openHistoryDrawer}
        aria-label="Abrir historial de esta sección"
        title="Historial"
        whileHover={reducedMotion ? undefined : { scale: 1.05 }}
        whileTap={reducedMotion ? undefined : { scale: 0.94 }}
        transition={MOTION_SPRINGS.gentle}
        className={`hidden size-8 shrink-0 cursor-pointer items-center justify-center rounded-full touch-manipulation lg:inline-flex ${ghost} ${focusRing}`}
      >
        <History className="size-3.5" aria-hidden />
      </motion.button>
      <motion.button
        type="button"
        data-island-direct-trigger
        onClick={toggleMenu}
        aria-expanded={expandedMode === "menu"}
        aria-controls={MENU_PANEL_ID}
        aria-label="Abrir menú de acceso rápido"
        title="Acceso rápido"
        whileHover={reducedMotion ? undefined : { scale: 1.05 }}
        whileTap={reducedMotion ? undefined : { scale: 0.94 }}
        transition={MOTION_SPRINGS.gentle}
        className={`relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full touch-manipulation max-lg:min-h-11 max-lg:min-w-11 lg:size-8 ${ghost} ${focusRing}`}
      >
        <LayoutGrid className="size-4 lg:size-3.5" aria-hidden />
      </motion.button>
    </motion.div>
  );
}
