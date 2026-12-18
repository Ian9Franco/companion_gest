"use client";

import { motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";
import { SpotifyLogo } from "@/components/dashboard/SpotifyLogo";
import {
  AGENDA_PANEL_ID,
  SPOTIFY_PANEL_ID,
} from "@/lib/dynamicIsland/islandConstants";
import { ISLAND_LAYOUT } from "@/lib/dynamicIsland/islandLayoutIds";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { IslandMetaSyncButton } from "./IslandMetaSyncButton";
import {
  PreviewAgendaRotating,
  PreviewAllDone,
  PreviewMetaSync,
  PreviewRest,
} from "./IslandPreviews";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  ui: IslandUi;
  state: UseIslandStateReturn;
  contentVariants: ReturnType<typeof import("@/lib/dynamicIsland/islandContentVariants").islandContentVariants>;
  timeReady: boolean;
};

export function IslandCompact({ ui, state, contentVariants, timeReady }: Props) {
  const {
    textPrimary,
    muted,
    faint,
    ghost,
    inset,
    progressTrack,
    progressPercent,
    countBadge,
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
    doneCount,
    myTodayTasks,
    dateLabel,
    timeLabel,
    reducedMotion,
    isBusy,
    toggleAgenda,
    toggleSpotify,
    showAgendaUnseenDot,
  } = state;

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
        <Check className="w-3.5 h-3.5" />
        Meta · {progress.succeededCount}/{progress.total}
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
      className="flex h-11 w-full min-w-0 items-center gap-1.5 px-3 sm:px-3.5"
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
      ) : (
        <motion.button
          type="button"
          onClick={toggleAgenda}
          aria-expanded={false}
          aria-controls={AGENDA_PANEL_ID}
          aria-label="Abrir agenda de hoy"
          title="Agenda de hoy"
          whileHover={reducedMotion ? undefined : { scale: 1.012 }}
          whileTap={reducedMotion ? undefined : { scale: 0.985 }}
          transition={MOTION_SPRINGS.gentle}
          className={`relative flex h-full min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-full text-left touch-manipulation ${textPrimary} ${focusRing}`}
        >
          <span className="flex min-w-0 flex-1 items-center">{compactPreview}</span>
          {showAgendaUnseenDot ? (
            <span
              className="absolute left-1 top-1.5 size-2 rounded-full bg-amber-400 shadow-[0_0_0_1.5px_rgba(0,0,0,0.35)]"
              aria-hidden
            />
          ) : null}
          <ChevronDown aria-hidden className={`size-3.5 shrink-0 ${muted}`} />
        </motion.button>
      )}
      {spotify ? (
        <>
          <span aria-hidden className={`h-6 w-px shrink-0 ${progressTrack}`} />
          <motion.button
            type="button"
            onClick={toggleSpotify}
            aria-expanded={false}
            aria-controls={SPOTIFY_PANEL_ID}
            aria-label={
              spotify.media.title
                ? `Abrir Spotify: ${spotify.media.title}`
                : "Abrir Spotify"
            }
            title={spotify.media.title || "Spotify"}
            whileHover={reducedMotion ? undefined : { scale: 1.06 }}
            whileTap={reducedMotion ? undefined : { scale: 0.94 }}
            transition={MOTION_SPRINGS.gentle}
            className={`inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2.5 touch-manipulation ${focusRing}`}
          >
            <SpotifyLogo size={18} className="shrink-0 text-[#1DB954]" />
                        {spotify.media.albumArt && (
                          <motion.img
                            layoutId={ISLAND_LAYOUT.spotifyArt}
                            transition={MOTION_SPRINGS.islandShell}
                            src={spotify.media.albumArt}
                            alt=""
                            className="size-6 shrink-0 rounded-md object-cover"
                          />
                        )}
          </motion.button>
        </>
      ) : null}
    </motion.div>
  );
}