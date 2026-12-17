import type { TimeTheme } from "@/lib/store";

/** Day themes use a dark frosted pill; night theme inverts to light frosted glass. */
export type IslandGlassTone = "day" | "night";

export function islandGlassTone(resolvedTheme: TimeTheme): IslandGlassTone {
  return resolvedTheme === "night" ? "night" : "day";
}

export function islandPillSurface(tone: IslandGlassTone): string {
  return tone === "night"
    ? "bg-white/88 backdrop-blur-xl border border-black/10 text-neutral-950 shadow-[0_8px_28px_rgba(0,0,0,0.22)]"
    : "bg-neutral-950/82 backdrop-blur-xl border border-white/15 text-white shadow-[0_8px_32px_rgba(0,0,0,0.35)]";
}

export function islandPopoverSurface(tone: IslandGlassTone): string {
  return islandPillSurface(tone);
}

export function islandTextMuted(tone: IslandGlassTone): string {
  return tone === "night" ? "text-neutral-600" : "text-white/65";
}

export function islandTextFaint(tone: IslandGlassTone): string {
  return tone === "night" ? "text-neutral-500" : "text-white/50";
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