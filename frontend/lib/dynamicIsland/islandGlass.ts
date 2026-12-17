import type { TimeTheme } from "@/lib/store";

/** Day themes use a dark frosted pill; night theme inverts to light frosted glass. */
export type IslandGlassTone = "day" | "night";

export function islandGlassTone(resolvedTheme: TimeTheme): IslandGlassTone {
  return resolvedTheme === "night" ? "night" : "day";
}

/** Frosted fill + border (no box-shadow — shadow lives on a sibling layer). */
export function islandPillClasses(tone: IslandGlassTone): string {
  return tone === "night"
    ? "bg-white/88 backdrop-blur-xl border border-black/10"
    : "bg-neutral-950/88 backdrop-blur-xl border border-white/15";
}

/** Primary copy on the pill / expanded panel (content sits beside glass layers, not inside them). */
export function islandTextPrimary(tone: IslandGlassTone): string {
  return tone === "night" ? "text-neutral-950" : "text-white";
}

export function islandPillBoxShadow(tone: IslandGlassTone): string {
  return tone === "night"
    ? "0 8px 28px rgba(0, 0, 0, 0.22)"
    : "0 12px 40px rgba(0, 0, 0, 0.45)";
}

export function islandShellRadiusPx(expanded: boolean): number {
  return expanded ? 32 : 22;
}

/** @deprecated Use islandPillClasses + islandPillBoxShadow on the rounded shell. */
export function islandPillSurface(tone: IslandGlassTone): string {
  return islandPillClasses(tone);
}

/** iOS-like pill (22px) vs expanded squircle (32px). */
export function islandShellShape(expanded: boolean): string {
  return expanded ? "rounded-[32px]" : "rounded-[22px]";
}

export function islandPopoverSurface(tone: IslandGlassTone): string {
  return islandPillClasses(tone);
}

export function islandTextMuted(tone: IslandGlassTone): string {
  return tone === "night" ? "text-neutral-700" : "text-white/85";
}

export function islandTextFaint(tone: IslandGlassTone): string {
  return tone === "night" ? "text-neutral-600" : "text-white/72";
}

export function islandInsetSurface(tone: IslandGlassTone): string {
  return tone === "night"
    ? "bg-black/[0.06] border border-black/10"
    : "bg-white/10 border border-white/12";
}

export function islandProgressTrack(tone: IslandGlassTone): string {
  return tone === "night" ? "bg-black/10" : "bg-white/15";
}

export function islandGhostButton(tone: IslandGlassTone): string {
  return tone === "night"
    ? "bg-black/8 hover:bg-black/14 text-neutral-950"
    : "bg-white/12 hover:bg-white/22 text-white";
}

export function islandPlayButton(tone: IslandGlassTone): string {
  return tone === "night"
    ? "bg-neutral-950 text-white hover:bg-neutral-800"
    : "bg-white text-neutral-950 hover:bg-white/90";
}

export function islandDivider(tone: IslandGlassTone): string {
  return tone === "night" ? "border-black/10" : "border-white/12";
}

/** Time / mono accent on pill chrome — not `--ui-accent-ink` (meant for light app surfaces). */
export function islandTimeText(tone: IslandGlassTone): string {
  return tone === "night" ? "text-amber-700" : "text-amber-300";
}

/** Inline links on frosted pill / popover surfaces. */
export function islandLinkText(tone: IslandGlassTone): string {
  return tone === "night"
    ? "text-amber-800 hover:text-amber-950 hover:underline"
    : "text-amber-300 hover:text-amber-200 hover:underline";
}

/** Today task count chip on the pill. */
export function islandTaskCountBadge(tone: IslandGlassTone): string {
  return tone === "night"
    ? "bg-amber-100/90 text-amber-900 border border-amber-200/70"
    : "bg-white/12 text-amber-300 border border-white/15";
}

/** Small CTA chips inside the portaled popover (e.g. Planificador). */
export function islandSoftAction(tone: IslandGlassTone): string {
  return tone === "night"
    ? "bg-amber-100/95 text-amber-950 border border-amber-300/65"
    : "bg-white/22 text-white border border-white/28";
}