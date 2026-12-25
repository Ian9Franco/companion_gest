"use client";

import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, Droplets, History, LayoutGrid, Moon, Sun, Sunset } from "lucide-react";
import { useLiquidGlassTheme } from "@/lib/liquidGlassTheme";
import { MENU_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import type { IslandUi } from "./islandUiClasses";

function DockTooltipButton({
  label,
  reducedMotion,
  ui,
  children,
}: {
  label: string;
  reducedMotion: boolean;
  ui: IslandUi;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {children}
      <AnimatePresence>
        {open ? (
          <motion.span
            role="tooltip"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 3, scale: 0.96 }}
            transition={MOTION_SPRINGS.snappy}
            className={`pointer-events-none absolute left-1/2 top-[calc(100%+7px)] z-50 hidden -translate-x-1/2 whitespace-nowrap rounded-lg px-2 py-0.5 text-[10px] font-bold shadow-md lg:block ${
              ui.tone === "night"
                ? "bg-[#141413] text-[#FAF8F3]"
                : "bg-[#FAF8F3] text-[#141413]"
            }`}
          >
            {label}
          </motion.span>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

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

  const { enabled: liquidGlass, toggle: toggleLiquidGlass } = useLiquidGlassTheme();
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
        className={`relative inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full touch-manipulation lg:hidden ${ghost} ${focusRing}`}
      >
        <Bell className="size-3.5" aria-hidden />
        {unreadNotifications > 0 ? (
          <span
            aria-hidden
            className={`pointer-events-none absolute -right-0.5 -top-0.5 inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-full px-1 text-[8.5px] font-extrabold leading-none tabular-nums ${notifBadge}`}
          >
            {unreadNotifications > 9 ? "9+" : unreadNotifications}
          </span>
        ) : null}
      </motion.button>

      <DockTooltipButton label={themeTitle} reducedMotion={Boolean(reducedMotion)} ui={ui}>
        <motion.button
          type="button"
          onClick={cycleTheme}
          aria-label={themeTitle}
          whileHover={reducedMotion ? undefined : { scale: 1.07 }}
          whileTap={reducedMotion ? undefined : { scale: 0.92 }}
          transition={MOTION_SPRINGS.snappy}
          className={`${extraDisplayClass} ${
            size === "panel" ? "size-9" : "size-8"
          } shrink-0 cursor-pointer items-center justify-center rounded-full touch-manipulation ${ghost} ${focusRing}`}
        >
          <ThemeIcon className="size-3.5" aria-hidden />
        </motion.button>
      </DockTooltipButton>

      <DockTooltipButton
        label={liquidGlass ? "Liquid Glass: Activo" : "Activar Liquid Glass"}
        reducedMotion={Boolean(reducedMotion)}
        ui={ui}
      >
        <motion.button
          type="button"
          onClick={toggleLiquidGlass}
          aria-pressed={liquidGlass}
          aria-label={liquidGlass ? "Desactivar Liquid Glass" : "Activar Liquid Glass"}
          whileHover={reducedMotion ? undefined : { scale: 1.07 }}
          whileTap={reducedMotion ? undefined : { scale: 0.92 }}
          transition={MOTION_SPRINGS.snappy}
          className={`${extraDisplayClass} ${
            size === "panel" ? "size-9" : "size-8"
          } shrink-0 cursor-pointer items-center justify-center rounded-full touch-manipulation ${
            liquidGlass ? ui.menuTileActive : ghost
          } ${focusRing}`}
        >
          <Droplets className="size-3.5" aria-hidden />
        </motion.button>
      </DockTooltipButton>

      <DockTooltipButton label="Historial" reducedMotion={Boolean(reducedMotion)} ui={ui}>
        <motion.button
          type="button"
          onClick={openHistoryDrawer}
          aria-label="Abrir historial de esta sección"
          whileHover={reducedMotion ? undefined : { scale: 1.07 }}
          whileTap={reducedMotion ? undefined : { scale: 0.92 }}
          transition={MOTION_SPRINGS.snappy}
          className={`${extraDisplayClass} ${
            size === "panel" ? "size-9" : "size-8"
          } shrink-0 cursor-pointer items-center justify-center rounded-full touch-manipulation ${ghost} ${focusRing}`}
        >
          <History className="size-3.5" aria-hidden />
        </motion.button>
      </DockTooltipButton>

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
          className={`relative inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full touch-manipulation lg:hidden ${ghost} ${focusRing}`}
        >
          <LayoutGrid className="size-3.5" aria-hidden />
        </motion.button>
      ) : null}
    </div>
  );
}
