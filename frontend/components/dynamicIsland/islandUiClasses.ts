import {
  islandCountdownChipClass,
  islandDangerButtonClass,
  islandDivider,
  islandGhostButton,
  islandGlassTone,
  islandInsetSurface,
  islandKbdClass,
  islandLinkText,
  islandMenuTileActiveClass,
  islandMenuTileClass,
  islandNotificationBadgeClass,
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
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--text-sidebar)_45%,transparent)]";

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
    menuTile: islandMenuTileClass(tone),
    menuTileActive: islandMenuTileActiveClass(tone),
    dangerBtn: islandDangerButtonClass(tone),
    kbd: islandKbdClass(tone),
    notifBadge: islandNotificationBadgeClass(tone),
    countdownChip: (imminent: boolean) => islandCountdownChipClass(tone, imminent),
    focusRing,
  };
}

export type IslandUi = ReturnType<typeof buildIslandUi>;
export type { IslandGlassTone };
