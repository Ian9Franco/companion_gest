import type { TimeTheme } from "@/lib/store";

/** Day themes use a dark frosted pill; night theme inverts to light frosted glass. */
export type IslandGlassTone = "day" | "night";

export function islandGlassTone(resolvedTheme: TimeTheme): IslandGlassTone {
  return resolvedTheme === "night" ? "night" : "day";
}

/**
 * Frosted fill + border (no box-shadow — shadow lives on a sibling layer).
 * Opacidad alta a propósito: al expandirse la píldora queda sobre el
 * backdrop con dim/blur del editor, y un fill translúcido lava el
 * contraste de los textos chicos (se veía borroso/desenfocado).
 */
export function islandPillClasses(tone: IslandGlassTone): string {
  return tone === "night"
    ? "bg-white/[0.94] backdrop-blur-xl border border-black/10"
    : "bg-neutral-950/[0.93] backdrop-blur-xl border border-white/15";
}

/** Primary copy on the pill / expanded panel (content sits beside glass layers, not inside them). */
export function islandTextPrimary(tone: IslandGlassTone): string {
  return tone === "night" ? "text-neutral-950" : "text-white";
}

export function islandPillBoxShadow(tone: IslandGlassTone): string {
  return tone === "night"
    ? "0 6px 24px rgba(0,0,0,0.16)"
    : "0 10px 36px rgba(0,0,0,0.32)";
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
  return tone === "night" ? "text-neutral-800" : "text-white/90";
}

export function islandTextFaint(tone: IslandGlassTone): string {
  return tone === "night" ? "text-neutral-600" : "text-white/85";
}

export function islandInsetSurface(tone: IslandGlassTone): string {
  return tone === "night"
    ? "bg-black/[0.08] border border-black/14"
    : "bg-white/14 border border-white/20";
}

export function islandProgressTrack(tone: IslandGlassTone): string {
  return tone === "night" ? "bg-black/18" : "bg-white/22";
}

/** Porcentaje de sync Meta (tandas) — alto contraste sobre la píldora. */
export function islandProgressPercent(tone: IslandGlassTone): string {
  return tone === "night"
    ? "text-neutral-950 font-extrabold"
    : "text-white font-extrabold";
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
  return tone === "night" ? "text-amber-900" : "text-amber-200";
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
    ? "bg-amber-100 text-amber-950 border border-amber-300/80"
    : "bg-amber-400/22 text-amber-100 border border-amber-300/35";
}

/** Small CTA chips inside the portaled popover (e.g. Planificador). */
export function islandSoftAction(tone: IslandGlassTone): string {
  return tone === "night"
    ? "bg-amber-100/95 text-amber-950 border border-amber-300/65"
    : "bg-white/22 text-white border border-white/28";
}

/** Mango táctil superior (estilo iOS / SmoothUI). */
export function islandDragHandle(tone: IslandGlassTone): string {
  return tone === "night" ? "bg-black/18" : "bg-white/35";
}

export type IslandGlowVariant = "default" | "meta" | "success" | "spotify";

/** Halo sutil detrás del shell — sin hardcode en componentes. */
export function islandAmbientGlowClass(
  tone: IslandGlassTone,
  variant: IslandGlowVariant,
): string {
  if (variant === "meta") {
    return tone === "night"
      ? "bg-[radial-gradient(ellipse_80%_120%_at_50%_-20%,rgba(251,191,36,0.35),transparent_70%)]"
      : "bg-[radial-gradient(ellipse_80%_120%_at_50%_-20%,rgba(251,191,36,0.22),transparent_72%)]";
  }
  if (variant === "success") {
    return tone === "night"
      ? "bg-[radial-gradient(ellipse_80%_120%_at_50%_-20%,rgba(74,222,128,0.28),transparent_70%)]"
      : "bg-[radial-gradient(ellipse_80%_120%_at_50%_-20%,rgba(74,222,128,0.2),transparent_72%)]";
  }
  if (variant === "spotify") {
    return "bg-[radial-gradient(ellipse_80%_120%_at_50%_-20%,rgba(29,185,84,0.25),transparent_70%)]";
  }
  return tone === "night"
    ? "bg-[radial-gradient(ellipse_90%_140%_at_50%_-30%,rgba(0,0,0,0.06),transparent_70%)]"
    : "bg-[radial-gradient(ellipse_90%_140%_at_50%_-30%,rgba(255,255,255,0.1),transparent_70%)]";
}

/** Cuerpo de panel expandido (padding consistente). */
export function islandPanelBodyClass(): string {
  return "flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto overscroll-contain px-4 pb-4 pt-0";
}

/** Mobile: dim + blur (Fase 0). Desktop 2.5: solo desenfoque suave de foco. */
export function islandBackdropMobileClass(): string {
  return "bg-black/42 backdrop-blur-md supports-[backdrop-filter]:bg-black/36";
}

export function islandBackdropDesktopClass(): string {
  return "bg-transparent backdrop-blur-[3px] supports-[backdrop-filter]:backdrop-blur-[4px]";
}

/** Highlight tipo “press shader” sobre el vidrio (SmoothUI). */
export function islandPressShaderClass(tone: IslandGlassTone): string {
  return tone === "night"
    ? "bg-[linear-gradient(165deg,rgba(255,255,255,0.55)_0%,rgba(255,255,255,0.08)_38%,transparent_62%)]"
    : "bg-[linear-gradient(165deg,rgba(255,255,255,0.2)_0%,rgba(255,255,255,0.04)_40%,transparent_65%)]";
}

export function islandSpecularRingClass(tone: IslandGlassTone): string {
  return tone === "night"
    ? "ring-1 ring-inset ring-white/40"
    : "ring-1 ring-inset ring-white/12";
}