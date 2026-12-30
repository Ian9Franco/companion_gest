"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  Clock,
  Droplets,
  History,
  LayoutGrid,
  Moon,
  Sun,
  Sunset,
  Waves,
} from "lucide-react";
import { useLiquidGlassTheme } from "@/lib/liquidGlassTheme";
import { useAmbientBackgroundMode } from "@/lib/ambientBackgroundMode";
import { MENU_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import type { ThemePreference } from "@/lib/store";
import type { IslandUi } from "./islandUiClasses";

const THEME_OPTIONS: {
  id: ThemePreference;
  label: string;
  Icon: typeof Sun;
}[] = [
  { id: "auto", label: "Auto", Icon: Clock },
  { id: "morning", label: "Mañana", Icon: Sun },
  { id: "afternoon", label: "Tarde", Icon: Sunset },
  { id: "night", label: "Noche", Icon: Moon },
];

function DockTooltipButton({
  label,
  reducedMotion,
  ui,
  disabled = false,
  children,
}: {
  label: string;
  reducedMotion: boolean;
  ui: IslandUi;
  disabled?: boolean;
  children: ReactNode;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const show = open && !disabled && pos !== null;

  const openTooltip = () => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const clampedLeft = Math.max(88, Math.min(window.innerWidth - 88, rect.left + rect.width / 2));
    setPos({ top: rect.bottom + 8, left: clampedLeft });
    setOpen(true);
  };

  return (
    <div
      ref={wrapRef}
      className="relative inline-flex"
      onMouseEnter={openTooltip}
      onMouseLeave={() => setOpen(false)}
      onFocus={openTooltip}
      onBlur={() => setOpen(false)}
    >
      {children}
      {typeof document !== "undefined"
        ? createPortal(
            <AnimatePresence>
              {show ? (
                <motion.span
                  role="tooltip"
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 3, scale: 0.96 }}
                  transition={MOTION_SPRINGS.snappy}
                  style={{ top: pos.top, left: pos.left }}
                  className={`pointer-events-none fixed z-[130] hidden -translate-x-1/2 whitespace-nowrap rounded-lg px-2 py-0.5 text-[10px] font-bold shadow-md lg:block ${
                    ui.tone === "night"
                      ? "bg-[#141413] text-[#FAF8F3]"
                      : "bg-[#FAF8F3] text-[#141413]"
                  }`}
                >
                  {label}
                </motion.span>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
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
  const { ghost, notifBadge, focusRing, textPrimary, muted, divider, menuTile, menuTileActive } = ui;
  const {
    themePreference,
    setThemePreference,
    resolvedTheme,
    unreadNotifications,
    openNotificationsDrawer,
    openHistoryDrawer,
    toggleMenu,
    expandedMode,
    reducedMotion,
  } = state;

  const { enabled: liquidGlass, toggle: toggleLiquidGlass } = useLiquidGlassTheme();
  const { isAsciiLiquid, toggle: toggleAmbientBg } = useAmbientBackgroundMode();
  const [themeOpen, setThemeOpen] = useState(false);
  const [portalReady, setPortalReady] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null);
  const themeBtnRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const prevExpandedRef = useRef(expandedMode);

  // Cierra el selector de tema automáticamente si la Dynamic Island se contrae o cambia de modo
  useEffect(() => {
    const prev = prevExpandedRef.current;
    prevExpandedRef.current = expandedMode;
    if (prev !== expandedMode && themeOpen) {
      const t = window.setTimeout(() => setThemeOpen(false), 0);
      return () => window.clearTimeout(t);
    }
  }, [expandedMode, themeOpen]);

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
  }${liquidGlass ? " · Liquid Glass" : ""}${isAsciiLiquid ? " · Agua ASCII" : ""}`;

  const extraDisplayClass = desktopOnlyExtras ? "hidden lg:inline-flex" : "inline-flex";

  const updatePopoverPosition = () => {
    const btn = themeBtnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const width = 236;
    const clampedLeft = Math.max(
      12,
      Math.min(window.innerWidth - width - 12, rect.left + rect.width / 2 - width / 2),
    );
    setPopoverPos({ top: rect.bottom + 10, left: clampedLeft });
  };

  const handleToggleThemeMenu = () => {
    if (!themeOpen) {
      updatePopoverPosition();
      setPortalReady(true);
      setThemeOpen(true);
    } else {
      setThemeOpen(false);
    }
  };

  useEffect(() => {
    if (!themeOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (themeBtnRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setThemeOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setThemeOpen(false);
    };
    const onViewportChange = () => updatePopoverPosition();

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onViewportChange);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onViewportChange);
    };
  }, [themeOpen]);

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

      <DockTooltipButton
        label={themeTitle}
        reducedMotion={Boolean(reducedMotion)}
        ui={ui}
        disabled={themeOpen}
      >
        <motion.button
          ref={themeBtnRef}
          type="button"
          onClick={handleToggleThemeMenu}
          aria-expanded={themeOpen}
          aria-haspopup="dialog"
          aria-label={themeTitle}
          whileHover={reducedMotion ? undefined : { scale: 1.07 }}
          whileTap={reducedMotion ? undefined : { scale: 0.92 }}
          transition={MOTION_SPRINGS.snappy}
          className={`relative ${extraDisplayClass} ${
            size === "panel" ? "size-9" : "size-8"
          } shrink-0 cursor-pointer items-center justify-center rounded-full touch-manipulation ${
            themeOpen ? menuTileActive : ghost
          } ${focusRing}`}
        >
          <ThemeIcon className="size-3.5" aria-hidden />
          {liquidGlass ? (
            <span
              aria-hidden
              className="pointer-events-none absolute bottom-1 right-1 size-1.5 rounded-full bg-sky-400 shadow-[0_0_6px_rgba(56,189,248,0.85)]"
            />
          ) : null}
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

      {portalReady
        ? createPortal(
            <AnimatePresence>
              {themeOpen && popoverPos ? (
                <motion.div
                  ref={popoverRef}
                  role="dialog"
                  aria-label="Selector de tema"
                  data-dynamic-island-panel="theme-selector"
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.97 }}
                  transition={MOTION_SPRINGS.snappy}
                  style={{ top: popoverPos.top, left: popoverPos.left, width: 236 }}
                  className={`dynamic-island-shell-glass fixed z-[140] rounded-2xl p-2.5 shadow-2xl ${textPrimary}`}
                >
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="text-[11px] font-extrabold tracking-tight">Tema</span>
                    <span className={`text-[10px] font-semibold ${muted}`}>
                      {resolvedTheme === "morning"
                        ? "Mañana"
                        : resolvedTheme === "afternoon"
                          ? "Tarde"
                          : "Noche"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {THEME_OPTIONS.map(({ id, label, Icon }) => {
                      const active = themePreference === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setThemePreference(id)}
                          aria-pressed={active}
                          className={`flex min-h-9 cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-[11.5px] font-bold transition-colors ${
                            active ? menuTileActive : menuTile
                          } ${focusRing}`}
                        >
                          <Icon className="size-3.5 shrink-0 opacity-90" aria-hidden />
                          <span className="truncate">{label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className={`mt-2.5 space-y-1.5 border-t pt-2.5 ${divider}`}>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={liquidGlass}
                      onClick={toggleLiquidGlass}
                      className={`flex w-full min-h-10 cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-all ${
                        liquidGlass
                          ? "liquid-glass-toggle-preview-solid"
                          : "liquid-glass-toggle-preview-glass"
                      } ${focusRing}`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Droplets className="size-3.5 shrink-0 opacity-90" aria-hidden />
                        <span className="min-w-0">
                          <span className="block truncate text-[11.5px] font-extrabold leading-tight">
                            Liquid Glass
                          </span>
                          <span className="block truncate text-[9.5px] leading-tight opacity-75">
                            {liquidGlass ? "Volver a sólido" : "Activar vidrio"}
                          </span>
                        </span>
                      </span>
                      <span
                        aria-hidden
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                          liquidGlass
                            ? "bg-sky-400/90"
                            : "bg-black/20 dark:bg-white/30 ring-1 ring-white/45"
                        }`}
                      >
                        <span
                          className={`keep-light block size-4 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out ${
                            liquidGlass ? "translate-x-4" : "translate-x-0"
                          }`}
                        />
                      </span>
                    </button>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={isAsciiLiquid}
                      onClick={toggleAmbientBg}
                      className={`flex w-full min-h-10 cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left transition-all ${
                        isAsciiLiquid ? menuTileActive : menuTile
                      } ${focusRing}`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <Waves className="size-3.5 shrink-0 opacity-90" aria-hidden />
                        <span className="min-w-0">
                          <span className="block truncate text-[11.5px] font-extrabold leading-tight">
                            Fondo Agua ASCII
                          </span>
                          <span className="block truncate text-[9.5px] leading-tight opacity-75">
                            {isAsciiLiquid ? "Volver a ferrofluido" : "Usar fondo del login"}
                          </span>
                        </span>
                      </span>
                      <span
                        aria-hidden
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                          isAsciiLiquid
                            ? "bg-emerald-400/90"
                            : "bg-black/20 dark:bg-white/30 ring-1 ring-white/45"
                        }`}
                      >
                        <span
                          className={`keep-light block size-4 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out ${
                            isAsciiLiquid ? "translate-x-4" : "translate-x-0"
                          }`}
                        />
                      </span>
                    </button>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </div>
  );
}
