import {
  islandDivider,
  islandGhostButton,
  islandGlassTone,
  islandInsetSurface,
  islandLinkText,
  islandPillBoxShadow,
  islandPillClasses,
  islandPlayButton,
  islandProgressPercent,
  islandProgressTrack,
  islandSoftAction,
  islandTaskCountBadge,
  islandTextFaint,
  islandTextMuted,
  islandTextPrimary,
  islandTimeText,
  type IslandGlassTone,
} from "@/lib/dynamicIsland/islandGlass";
import type { TimeTheme } from "@/lib/store";

export function buildIslandUi(resolvedTheme: TimeTheme) {
  const tone = islandGlassTone(resolvedTheme);
  const focusRing =
    tone === "night"
      ? "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/50"
      : "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70";

  return {
    tone,
    textPrimary: islandTextPrimary(tone),
    muted: islandTextMuted(tone),
    faint: islandTextFaint(tone),
    ghost: islandGhostButton(tone),
    inset: islandInsetSurface(tone),
    progressTrack: islandProgressTrack(tone),
    progressPercent: islandProgressPercent(tone),
    divider: islandDivider(tone),
    pillClasses: islandPillClasses(tone),
    pillShadow: islandPillBoxShadow(tone),
    timeText: islandTimeText(tone),
    linkText: islandLinkText(tone),
    countBadge: islandTaskCountBadge(tone),
    softAction: islandSoftAction(tone),
    playBtn: islandPlayButton(tone),
    focusRing,
  };
}

export type IslandUi = ReturnType<typeof buildIslandUi>;
export type { IslandGlassTone };