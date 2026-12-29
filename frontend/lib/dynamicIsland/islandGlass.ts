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
export function islandPillClasses(_tone: IslandGlassTone): string {
  return "dynamic-island-shell-glass";
}

/** Primary copy on the pill / expanded panel (content sits beside glass layers, not inside them). */
export function islandTextPrimary(_tone: IslandGlassTone): string {
  return "text-[var(--text-sidebar)]";
}

export function islandPillBoxShadow(_tone: IslandGlassTone): string {
  return "0 12px 30px rgba(15, 15, 15, 0.2), inset 0 1px 0 rgba(255, 255, 255, 0.28)";
}

export function islandShellRadiusPx(expanded: boolean): number {
  return expanded ? 32 : 22;
}

/** Curvatura asimétrica: más redondeada hacia abajo al expandirse (silueta drop iOS). */
export function islandShellCornerRadii(expanded: boolean) {
  return expanded
    ? {
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        borderBottomLeftRadius: 52,
        borderBottomRightRadius: 52,
      }
    : {
        borderTopLeftRadius: 22,
        borderTopRightRadius: 22,
        borderBottomLeftRadius: 22,
        borderBottomRightRadius: 22,
      };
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

export function islandTextMuted(_tone: IslandGlassTone): string {
  return "text-[var(--text-sidebar-muted)]";
}

export function islandTextFaint(_tone: IslandGlassTone): string {
  return "text-[color-mix(in_srgb,var(--text-sidebar-muted)_88%,transparent)]";
}

export function islandInsetSurface(_tone: IslandGlassTone): string {
  return "bg-[color-mix(in_srgb,var(--bg-sidebar-card)_82%,transparent)] border border-[color-mix(in_srgb,var(--text-sidebar)_12%,transparent)]";
}

export function islandProgressTrack(_tone: IslandGlassTone): string {
  return "bg-[color-mix(in_srgb,var(--text-sidebar)_18%,transparent)]";
}

/** Porcentaje de sync Meta (tandas) — alto contraste sobre la píldora. */
export function islandProgressPercent(tone: IslandGlassTone): string {
  return tone === "night"
    ? "text-neutral-950 font-extrabold"
    : "text-white font-extrabold";
}

export function islandGhostButton(_tone: IslandGlassTone): string {
  return "bg-[color-mix(in_srgb,var(--bg-sidebar-hover)_65%,transparent)] hover:bg-[color-mix(in_srgb,var(--bg-sidebar-hover)_90%,transparent)] text-[var(--text-sidebar)]";
}

export function islandPlayButton(tone: IslandGlassTone): string {
  return tone === "night"
    ? "bg-neutral-950 text-white hover:bg-neutral-800"
    : "bg-white text-neutral-950 hover:bg-white/90";
}

export function islandDivider(_tone: IslandGlassTone): string {
  return "border-[color-mix(in_srgb,var(--text-sidebar)_14%,transparent)]";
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

/** Mango táctil inferior de la isla expandida (estilo iOS). */
export function islandDragHandle(tone: IslandGlassTone): string {
  return tone === "night" ? "bg-black/18" : "bg-white/35";
}

export type IslandGlowVariant = "default" | "meta" | "success" | "spotify" | "notification";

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
  if (variant === "notification") {
    return tone === "night"
      ? "bg-[radial-gradient(ellipse_85%_125%_at_50%_-20%,rgba(56,189,248,0.3),transparent_70%)]"
      : "bg-[radial-gradient(ellipse_85%_125%_at_50%_-20%,rgba(56,189,248,0.24),transparent_72%)]";
  }
  if (variant === "success") {
    return tone === "night"
      ? "bg-[radial-gradient(ellipse_80%_120%_at_50%_-20%,rgba(74,222,128,0.28),transparent_70%)]"
      : "bg-[radial-gradient(ellipse_80%_120%_at_50%_-20%,rgba(74,222,128,0.2),transparent_72%)]";
  }
  if (variant === "spotify") {
    return tone === "night"
      ? "bg-[radial-gradient(ellipse_80%_120%_at_50%_-20%,rgba(255,255,255,0.12),transparent_70%)]"
      : "bg-[radial-gradient(ellipse_80%_120%_at_50%_-20%,rgba(0,0,0,0.08),transparent_72%)]";
  }
  return tone === "night"
    ? "bg-[radial-gradient(ellipse_90%_140%_at_50%_-30%,rgba(0,0,0,0.06),transparent_70%)]"
    : "bg-[radial-gradient(ellipse_90%_140%_at_50%_-30%,rgba(255,255,255,0.1),transparent_70%)]";
}

/** Cuerpo de panel expandido (sin scroll forzado; aire inferior para la curva). */
export function islandPanelBodyClass(): string {
  return "flex min-h-0 flex-1 flex-col gap-2.5 px-5 pb-7 pt-0";
}

/** Agenda: más aire respecto al borde redondeado y la curva inferior del shell. */
export function islandAgendaPanelBodyClass(): string {
  return "flex min-h-0 flex-1 flex-col gap-3 px-5 pb-8 pt-1";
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

export function islandSpecularRingClass(_tone: IslandGlassTone): string {
  return "ring-1 ring-inset ring-[color-mix(in_srgb,var(--text-sidebar)_14%,transparent)]";
}

/** Tarjeta táctil del panel Menú (acceso rápido). */
export function islandMenuTileClass(_tone: IslandGlassTone): string {
  return "bg-[color-mix(in_srgb,var(--bg-sidebar-card)_84%,transparent)] hover:bg-[color-mix(in_srgb,var(--bg-sidebar-hover)_88%,transparent)] border border-[color-mix(in_srgb,var(--text-sidebar)_12%,transparent)] hover:border-[color-mix(in_srgb,var(--text-sidebar)_20%,transparent)] text-[var(--text-sidebar)]";
}

/** Tarjeta activa en Menú (sección actual o estado activado). */
export function islandMenuTileActiveClass(tone: IslandGlassTone): string {
  return tone === "night"
    ? "bg-amber-200/70 border border-amber-400/75 text-amber-950"
    : "bg-amber-400/20 border border-amber-300/40 text-amber-100";
}

/** Acción destructiva sutil en Menú (Cerrar sesión). */
export function islandDangerButtonClass(tone: IslandGlassTone): string {
  return tone === "night"
    ? "bg-red-500/10 hover:bg-red-500/18 border border-red-500/25 text-red-900"
    : "bg-red-500/14 hover:bg-red-500/24 border border-red-400/30 text-red-200";
}

/** Chip de atajo de teclado (<kbd>). */
export function islandKbdClass(_tone: IslandGlassTone): string {
  return "rounded-md px-1.5 py-0.5 font-mono text-[9.5px] font-bold tabular-nums bg-[color-mix(in_srgb,var(--text-sidebar)_12%,transparent)] text-[var(--text-sidebar-muted)] border border-[color-mix(in_srgb,var(--text-sidebar)_14%,transparent)]";
}

/** Contador de notificaciones no leídas sobre la píldora / menú. */
export function islandNotificationBadgeClass(tone: IslandGlassTone): string {
  return tone === "night"
    ? "bg-amber-400 text-neutral-950 border border-amber-500/50"
    : "bg-amber-400 text-neutral-950 border border-amber-200/60";
}

/** Chip de cuenta regresiva de próxima tarea. */
export function islandCountdownChipClass(
  tone: IslandGlassTone,
  imminent: boolean,
): string {
  if (imminent) {
    return tone === "night"
      ? "bg-amber-200/85 text-amber-950 border border-amber-400/70"
      : "bg-amber-400/22 text-amber-100 border border-amber-300/40";
  }
  return "bg-[color-mix(in_srgb,var(--text-sidebar)_11%,transparent)] text-[var(--text-sidebar-muted)] border border-[color-mix(in_srgb,var(--text-sidebar)_14%,transparent)]";
}