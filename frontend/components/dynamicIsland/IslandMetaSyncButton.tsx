"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Loader2, RefreshCw } from "lucide-react";
import { useMetaSyncOptional } from "@/components/meta/MetaSyncProvider";
import { MOTION_EASING, MOTION_SPRINGS } from "@/lib/motion/presets";

type IslandMetaSyncApi = NonNullable<ReturnType<typeof useMetaSyncOptional>>;

export function IslandMetaSyncButton({
  metaSync,
  ghost,
  disabled,
  compact = false,
}: {
  metaSync: IslandMetaSyncApi;
  ghost: string;
  disabled: boolean;
  compact?: boolean;
}) {
  const [spinKick, setSpinKick] = useState(false);
  const running = metaSync.displayProgress.status === "running";
  const progressLabel =
    running && metaSync.displayProgress.total > 0
      ? `${metaSync.displayProgress.completed}/${metaSync.displayProgress.total}`
      : null;

  return (
    <motion.button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        setSpinKick(true);
        void metaSync.syncBatch(10);
      }}
      disabled={disabled || running}
      title={metaSync.teamSyncBlockedMessage || "Actualizar Meta Ads (tanda 10)"}
      aria-label="Actualizar Meta Ads"
      whileHover={running || disabled ? undefined : { scale: 1.03 }}
      whileTap={running || disabled ? undefined : { scale: 0.94 }}
      transition={MOTION_SPRINGS.gentle}
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1 rounded-xl font-bold touch-manipulation disabled:cursor-not-allowed disabled:opacity-45 ${
        compact ? "max-lg:min-h-11 max-lg:min-w-10 lg:size-8" : "min-h-9 px-2.5 py-1"
      } text-[10px] ${ghost}`}
    >
      {running ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <motion.span
          className="inline-flex origin-center"
          animate={{ rotate: spinKick ? 360 : 0 }}
          transition={
            spinKick
              ? { duration: 0.65, ease: MOTION_EASING.editorial }
              : MOTION_SPRINGS.gentle
          }
          onAnimationComplete={() => setSpinKick(false)}
          whileHover={{ rotate: 72 }}
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </motion.span>
      )}
      {!compact ? (
        <span>{running && progressLabel ? progressLabel : "Actualizar"}</span>
      ) : null}
    </motion.button>
  );
}