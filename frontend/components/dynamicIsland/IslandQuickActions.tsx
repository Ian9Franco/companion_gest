"use client";

import { motion } from "framer-motion";
import { Bell, History, LayoutGrid, Moon, Sun, Sunset } from "lucide-react";
import { MENU_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  ui: IslandUi;
  state: UseIslandStateReturn;
  /** En Agenda/Compact se muestran siempre en desktop; en mobile solo Bell + Menú. */
  showMenuOnMobile?: boolean;
  /** Cuando true, en mobile también oculta Tema e Historial (compact/agenda). */
  desktopOnlyExtras?: boolean;
  /** Ajuste de tamaño para header expandido (agenda) vs píldora compacta. */
  size?: "compact" | "panel";
};

export function IslandQuickActions({
  ui,
  state,
  showMenuOnMobile = true,
  desktopOnlyExtras = true,
  size = "compact",
}: Props) {
  const { ghost, notifBadge, focusRing } = ui;
  const {
    themePreference,
    resolvedTheme,
    cycleTheme,
    unreadNotifications,
    openNotificationsDrawer,
    openHistoryDrawer,
    toggleMenu,
    expandedMode,
    reducedMotion,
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

  const desktopSizeClass = size === "panel" ? "lg:size-9" : "lg:size-8";
  const extraDisplayClass = desktopOnlyExtras ? "hidden lg:inline-flex" : "inline-flex";

  return (
    <div className="flex shrink-0 items-center gap-1" data-island-direct-trigger>
      <motion.button
        type="button"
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
        className={`relative inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full touch-manipulation max-lg:min-h-11 max-lg:min-w-11 ${desktopSizeClass} ${ghost} ${focusRing}`}
      >
        <Bell className="size-4 lg:size-3.5" aria-hidden />
        {unreadNotifications > 0 ? (
          <span
            aria-hidden
            className={`pointer-events-none absolute right-0 top-0 inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-extrabold leading-none tabular-nums ${notifBadge}`}
          >
            {unreadNotifications > 9 ? "9+" : unreadNotifications}
          </span>
        ) : null}
      </motion.button>

      <motion.button
        type="button"
        onClick={cycleTheme}
        aria-label={themeTitle}
        title={themeTitle}
        whileHover={reducedMotion ? undefined : { scale: 1.05 }}
        whileTap={reducedMotion ? undefined : { scale: 0.94 }}
        transition={MOTION_SPRINGS.gentle}
        className={`${extraDisplayClass} ${
          size === "panel" ? "size-9" : "size-8"
        } shrink-0 cursor-pointer items-center justify-center rounded-full touch-manipulation ${ghost} ${focusRing}`}
      >
        <ThemeIcon className="size-3.5" aria-hidden />
      </motion.button>

      <motion.button
        type="button"
        onClick={openHistoryDrawer}
        aria-label="Abrir historial de esta sección"
        title="Historial"
        whileHover={reducedMotion ? undefined : { scale: 1.05 }}
        whileTap={reducedMotion ? undefined : { scale: 0.94 }}
        transition={MOTION_SPRINGS.gentle}
        className={`${extraDisplayClass} ${
          size === "panel" ? "size-9" : "size-8"
        } shrink-0 cursor-pointer items-center justify-center rounded-full touch-manipulation ${ghost} ${focusRing}`}
      >
        <History className="size-3.5" aria-hidden />
      </motion.button>

      {showMenuOnMobile ? (
        <motion.button
          type="button"
          onClick={toggleMenu}
          aria-expanded={expandedMode === "menu"}
          aria-controls={MENU_PANEL_ID}
          aria-label="Abrir menú de acceso rápido"
          title="Acceso rápido"
          whileHover={reducedMotion ? undefined : { scale: 1.05 }}
          whileTap={reducedMotion ? undefined : { scale: 0.94 }}
          transition={MOTION_SPRINGS.gentle}
          className={`relative inline-flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-full touch-manipulation lg:hidden ${ghost} ${focusRing}`}
        >
          <LayoutGrid className="size-4" aria-hidden />
        </motion.button>
      ) : null}
    </div>
  );
}
