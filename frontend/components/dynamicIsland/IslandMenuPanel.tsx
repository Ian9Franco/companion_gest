"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  Bell,
  CalendarClock,
  CalendarDays,
  CircleCheck,
  CircleMinus,
  CircleOff,
  ClipboardPlus,
  Clock,
  Compass,
  Droplets,
  History,
  LogOut,
  Moon,
  PartyPopper,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  Snowflake,
  Sparkles,
  Sun,
  Sunset,
} from "lucide-react";
import { openAiAgentDrawer, openAiPromptDrawer } from "@/lib/ai/aiDrawerEvents";
import { useAiConnectionStatus } from "@/lib/ai/useAiConnectionStatus";
import { AiProviderLogo } from "@/components/ui/AiProviderLogo";
import { useAppStore } from "@/lib/store";
import { MENU_PANEL_ID } from "@/lib/dynamicIsland/islandConstants";
import { islandAgendaPanelBodyClass } from "@/lib/dynamicIsland/islandGlass";
import type { UseIslandStateReturn } from "@/lib/dynamicIsland/useIslandState";
import {
  LIST_CONTAINER_VARIANTS,
  LIST_ITEM_VARIANTS,
  MOTION_SPRINGS,
} from "@/lib/motion/presets";
import {
  setSeasonPreference,
  useSeasonalEvent,
  useSeasonPreference,
  type SeasonPreference,
} from "@/lib/seasonalEvents";
import { useLiquidGlassTheme } from "@/lib/liquidGlassTheme";
import type { ThemePreference } from "@/lib/store";
import { IslandAnimatedNumber } from "./IslandAnimatedNumber";
import { IslandExpandedPanel } from "./IslandExpandedPanel";
import { IslandMetaTools } from "./IslandMetaTools";
import { IslandSpotifyChip } from "./IslandSpotifyChip";
import { PinterestLogo } from "@/components/ui/PinterestLogo";
import { startCompanionTour } from "@/lib/tour/tourSteps";
import type { IslandUi } from "./islandUiClasses";

const SEASON_ORDER: SeasonPreference[] = ["auto", "doomsday-christmas", "new-year", "off"];

type Props = {
  ui: IslandUi;
  state: UseIslandStateReturn;
  contentVariants: ReturnType<
    typeof import("@/lib/dynamicIsland/islandContentVariants").islandContentVariants
  >;
  seasonPaused?: boolean;
  onSeasonPause?: (paused: boolean) => void;
};

export function IslandMenuPanel({
  ui,
  state,
  contentVariants,
  seasonPaused = false,
  onSeasonPause,
}: Props) {
  const {
    textPrimary,
    muted,
    faint,
    ghost,
    menuTile,
    menuTileActive,
    dangerBtn,
    kbd,
    notifBadge,
    divider,
    focusRing,
  } = ui;

  const {
    currentUser,
    themePreference,
    setThemePreference,
    resolvedTheme,
    isBusy,
    toggleBusy,
    pendingMutations,
    syncNow,
    unreadNotifications,
    openNotificationsDrawer,
    openHistoryDrawer,
    setNewModalOpen,
    logout,
    spotify,
    collapseIsland,
    setMode,
    reducedMotion,
  } = state;

  const { selectedFlavorId } = useAppStore();
  const aiConn = useAiConnectionStatus(selectedFlavorId);
  const season = useSeasonalEvent();
  const seasonPref = useSeasonPreference();
  const { enabled: liquidGlass, toggle: toggleLiquidGlass } = useLiquidGlassTheme();

  const ThemeIcon =
    resolvedTheme === "night" ? Moon : resolvedTheme === "afternoon" ? Sunset : Sun;

  const themeLabel =
    themePreference === "auto"
      ? `Auto · ${
          resolvedTheme === "morning"
            ? "Mañana"
            : resolvedTheme === "afternoon"
              ? "Tarde"
              : "Noche"
        }`
      : themePreference === "morning"
        ? "Mañana"
        : themePreference === "afternoon"
          ? "Tarde"
          : "Noche";

  const SeasonIcon =
    seasonPref === "doomsday-christmas"
      ? Snowflake
      : seasonPref === "new-year"
        ? PartyPopper
        : seasonPref === "off"
          ? CircleOff
          : CalendarClock;

  const seasonLabel =
    seasonPref === "auto"
      ? "Auto"
      : seasonPref === "doomsday-christmas"
        ? "Navidad"
        : seasonPref === "new-year"
          ? "Año Nuevo"
          : "Apagado";

  const cycleSeason = () => {
    const idx = SEASON_ORDER.indexOf(seasonPref);
    const next = SEASON_ORDER[(idx + 1) % SEASON_ORDER.length] ?? "auto";
    setSeasonPreference(next);
    onSeasonPause?.(false);
  };

  return (
    <IslandExpandedPanel
      id={MENU_PANEL_ID}
      panelKey="expanded-menu"
      ariaLabel="Centro de acceso rápido"
      ui={ui}
      title="Acceso rápido"
      icon={<Compass className="size-4" aria-hidden />}
      subtitle={
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span
            className={`size-1.5 rounded-full ${
              isBusy ? "bg-amber-400" : "bg-[#22C55E]"
            }`}
            aria-hidden
          />
          <span>{isBusy ? "En llamada" : "Disponible"}</span>
          {currentUser?.name ? <span className={faint}>· {currentUser.name}</span> : null}
        </span>
      }
      onCollapse={collapseIsland}
      reducedMotion={Boolean(reducedMotion)}
      contentVariants={contentVariants}
      chromeClassName="px-5 pb-2.5 pt-2"
      bodyClassName={islandAgendaPanelBodyClass()}
      trailing={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode("agenda")}
            aria-label="Ir a Agenda"
            title="Agenda de hoy"
            className={`inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2.5 text-[10.5px] font-bold touch-manipulation ${ghost} ${focusRing}`}
          >
            <CalendarDays className="size-3.5" aria-hidden />
            <span>Agenda</span>
          </button>
          {spotify ? (
            <IslandSpotifyChip
              spotify={spotify}
              onClick={() => setMode("spotify")}
              focusRing={focusRing}
              variant="compact"
              reducedMotion={Boolean(reducedMotion)}
            />
          ) : null}
        </div>
      }
    >
      <motion.div
        variants={LIST_CONTAINER_VARIANTS}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-2 gap-2"
      >
        <motion.button
          type="button"
          variants={LIST_ITEM_VARIANTS}
          whileTap={reducedMotion ? undefined : { scale: 0.98 }}
          transition={MOTION_SPRINGS.snappy}
          onClick={() => setMode("search")}
          className={`flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left transition-colors touch-manipulation ${menuTile} ${focusRing}`}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <Search className="size-4 shrink-0 opacity-85" aria-hidden />
            <span className="min-w-0">
              <span className={`block truncate text-xs font-extrabold ${textPrimary}`}>
                Buscar
              </span>
              <span className={`block truncate text-[10px] ${muted}`}>En toda la app</span>
            </span>
          </span>
          <kbd className={`hidden shrink-0 sm:inline-block ${kbd}`}>⌘K</kbd>
        </motion.button>

        <motion.button
          type="button"
          variants={LIST_ITEM_VARIANTS}
          whileTap={reducedMotion ? undefined : { scale: 0.98 }}
          transition={MOTION_SPRINGS.snappy}
          onClick={() => setMode("newtask")}
          className={`flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left transition-colors touch-manipulation ${menuTile} ${focusRing}`}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <Plus className="size-4 shrink-0 opacity-85" aria-hidden />
            <span className="min-w-0">
              <span className={`block truncate text-xs font-extrabold ${textPrimary}`}>
                Tarea rápida
              </span>
              <span className={`block truncate text-[10px] ${muted}`}>Para hoy</span>
            </span>
          </span>
          <kbd className={`hidden shrink-0 sm:inline-block ${kbd}`}>N</kbd>
        </motion.button>

        {aiConn.connected && (
          <motion.button
            type="button"
            variants={LIST_ITEM_VARIANTS}
            whileTap={reducedMotion ? undefined : { scale: 0.98 }}
            transition={MOTION_SPRINGS.snappy}
            onClick={() => {
              collapseIsland();
              openAiAgentDrawer({
                credentialId: aiConn.credentialId ?? undefined,
                provider: aiConn.provider ?? undefined,
                modelId: aiConn.modelId ?? undefined,
                usageLabel: aiConn.usageLabel,
                autoSend: false,
              });
            }}
            className="ai-metal-btn col-span-2 flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left touch-manipulation"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <AiProviderLogo provider={aiConn.provider} className="size-4 shrink-0" />
              <span className="min-w-0">
                <span className={`block truncate text-xs font-extrabold ${textPrimary}`}>
                  Chat IA ({aiConn.provider === "openrouter" ? "OpenRouter" : "Gemini"})
                </span>
                <span className={`block truncate text-[10px] ${muted}`}>
                  {aiConn.modelId ?? "Abrir conversación"}
                </span>
              </span>
            </span>
          </motion.button>
        )}

        <motion.button
          type="button"
          variants={LIST_ITEM_VARIANTS}
          whileTap={reducedMotion ? undefined : { scale: 0.98 }}
          transition={MOTION_SPRINGS.snappy}
          onClick={() => {
            collapseIsland();
            openAiPromptDrawer();
          }}
          className={`col-span-2 flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left transition-colors touch-manipulation ${menuTile} ${focusRing}`}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <Sparkles className="size-4 shrink-0 opacity-85" aria-hidden />
            <span className="min-w-0">
              <span className={`block truncate text-xs font-extrabold ${textPrimary}`}>
                Prompts IA
              </span>
              <span className={`block truncate text-[10px] ${muted}`}>
                Cliente actual o cartera
              </span>
            </span>
          </span>
        </motion.button>

        <motion.button
          type="button"
          variants={LIST_ITEM_VARIANTS}
          whileTap={reducedMotion ? undefined : { scale: 0.98 }}
          transition={MOTION_SPRINGS.snappy}
          onClick={openNotificationsDrawer}
          className={`flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left transition-colors touch-manipulation ${menuTile} ${focusRing}`}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <Bell className="size-4 shrink-0 opacity-85" aria-hidden />
            <span className="min-w-0">
              <span className={`block truncate text-xs font-extrabold ${textPrimary}`}>
                Avisos
              </span>
              <span className={`block truncate text-[10px] ${muted}`}>
                {unreadNotifications > 0 ? `${unreadNotifications} sin leer` : "Al día"}
              </span>
            </span>
          </span>
          {unreadNotifications > 0 ? (
            <span
              className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1.5 text-[10px] font-extrabold tabular-nums ${notifBadge}`}
            >
              <IslandAnimatedNumber value={Math.min(unreadNotifications, 99)} />
              {unreadNotifications > 99 ? "+" : ""}
            </span>
          ) : null}
        </motion.button>

        <motion.button
          type="button"
          variants={LIST_ITEM_VARIANTS}
          whileTap={reducedMotion ? undefined : { scale: 0.98 }}
          transition={MOTION_SPRINGS.snappy}
          onClick={openHistoryDrawer}
          className={`flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left transition-colors touch-manipulation ${menuTile} ${focusRing}`}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <History className="size-4 shrink-0 opacity-85" aria-hidden />
            <span className="min-w-0">
              <span className={`block truncate text-xs font-extrabold ${textPrimary}`}>
                Historial
              </span>
              <span className={`block truncate text-[10px] ${muted}`}>Esta sección</span>
            </span>
          </span>
        </motion.button>

        <motion.div variants={LIST_ITEM_VARIANTS} className="col-span-2 grid grid-cols-2 gap-2">
          <Link
            href="/resources?pinterest=open"
            onClick={collapseIsland}
            className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left transition-colors touch-manipulation ${menuTile} ${focusRing}`}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <PinterestLogo className="size-4 shrink-0 text-[#E60023]" />
              <span className="min-w-0">
                <span className={`block truncate text-xs font-extrabold ${textPrimary}`}>
                  Pinterest
                </span>
                <span className={`block truncate text-[10px] ${muted}`}>
                  Biblioteca visual
                </span>
              </span>
            </span>
          </Link>

          <button
            type="button"
            onClick={() => {
              collapseIsland();
              window.setTimeout(() => startCompanionTour(), 160);
            }}
            className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2 text-left transition-colors touch-manipulation ${menuTile} ${focusRing}`}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Compass className="size-4 shrink-0 opacity-85" aria-hidden />
              <span className="min-w-0">
                <span className={`block truncate text-xs font-extrabold ${textPrimary}`}>
                  Tour guiado
                </span>
                <span className={`block truncate text-[10px] ${muted}`}>
                  Ver toda la app
                </span>
              </span>
            </span>
          </button>
        </motion.div>

        <motion.button
          type="button"
          variants={LIST_ITEM_VARIANTS}
          whileTap={reducedMotion ? undefined : { scale: 0.98 }}
          transition={MOTION_SPRINGS.snappy}
          onClick={toggleBusy}
          aria-pressed={isBusy}
          className={`flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left transition-colors touch-manipulation ${
            isBusy ? menuTileActive : menuTile
          } ${focusRing}`}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            {isBusy ? (
              <CircleMinus className="size-4 shrink-0" aria-hidden />
            ) : (
              <CircleCheck className="size-4 shrink-0 text-[#22C55E]" aria-hidden />
            )}
            <span className="min-w-0">
              <span className="block truncate text-xs font-extrabold">
                {isBusy ? "En llamada" : "Disponible"}
              </span>
              <span className={`block truncate text-[10px] ${isBusy ? "opacity-85" : muted}`}>
                {isBusy ? "Avisos silenciados" : "Estado activo"}
              </span>
            </span>
          </span>
          {pendingMutations > 0 ? (
            <span
              className={`inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-extrabold tabular-nums ${notifBadge}`}
              title={`${pendingMutations} cambio(s) pendiente(s)`}
            >
              {pendingMutations > 9 ? "9+" : pendingMutations}
            </span>
          ) : null}
        </motion.button>

        <motion.div
          variants={LIST_ITEM_VARIANTS}
          className={`col-span-2 rounded-2xl p-2.5 space-y-2 ${menuTile}`}
        >
          <div className="flex items-center justify-between gap-2 px-0.5">
            <span className="flex min-w-0 items-center gap-2">
              <ThemeIcon className="size-4 shrink-0 opacity-85" aria-hidden />
              <span className="min-w-0">
                <span className={`block truncate text-xs font-extrabold ${textPrimary}`}>
                  Tema
                </span>
                <span className={`block truncate text-[10px] ${muted}`}>{themeLabel}</span>
              </span>
            </span>

            <button
              type="button"
              role="switch"
              aria-checked={liquidGlass}
              onClick={toggleLiquidGlass}
              className={`inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-bold transition-all touch-manipulation ${
                liquidGlass
                  ? "liquid-glass-toggle-preview-solid"
                  : "liquid-glass-toggle-preview-glass"
              } ${focusRing}`}
            >
              <Droplets className="size-3 shrink-0" aria-hidden />
              <span>{liquidGlass ? "Sólido" : "Liquid Glass"}</span>
              <span
                aria-hidden
                className={`relative ml-0.5 inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors ${
                  liquidGlass
                    ? "bg-sky-400/90"
                    : "bg-white/30 ring-1 ring-white/45"
                }`}
              >
                <span
                  className={`keep-light block size-3 rounded-full bg-white shadow-xs transition-transform ${
                    liquidGlass ? "translate-x-3" : "translate-x-0"
                  }`}
                />
              </span>
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { id: "auto", label: "Auto", Icon: Clock },
                { id: "morning", label: "Mañana", Icon: Sun },
                { id: "afternoon", label: "Tarde", Icon: Sunset },
                { id: "night", label: "Noche", Icon: Moon },
              ] as { id: ThemePreference; label: string; Icon: typeof Sun }[]
            ).map(({ id, label, Icon }) => {
              const active = themePreference === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setThemePreference(id)}
                  aria-pressed={active}
                  className={`flex min-h-8 cursor-pointer items-center justify-center gap-1 rounded-xl px-1.5 py-1 text-[10.5px] font-bold transition-colors touch-manipulation ${
                    active ? menuTileActive : ghost
                  } ${focusRing}`}
                >
                  <Icon className="size-3 shrink-0 opacity-85" aria-hidden />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>
        </motion.div>

        <motion.button
          type="button"
          variants={LIST_ITEM_VARIANTS}
          whileTap={reducedMotion ? undefined : { scale: 0.98 }}
          transition={MOTION_SPRINGS.snappy}
          onClick={cycleSeason}
          className={`flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left transition-colors touch-manipulation ${menuTile} ${focusRing}`}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <SeasonIcon className="size-4 shrink-0 opacity-85" aria-hidden />
            <span className="min-w-0">
              <span className={`block truncate text-xs font-extrabold ${textPrimary}`}>
                Temporada
              </span>
              <span className={`block truncate text-[10px] ${muted}`}>{seasonLabel}</span>
            </span>
          </span>
        </motion.button>

        {pendingMutations > 0 ? (
          <motion.button
            type="button"
            variants={LIST_ITEM_VARIANTS}
            whileTap={reducedMotion ? undefined : { scale: 0.98 }}
            transition={MOTION_SPRINGS.snappy}
            onClick={() => void syncNow()}
            className={`flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left transition-colors touch-manipulation ${menuTileActive} ${focusRing}`}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <RefreshCw className="size-4 shrink-0" aria-hidden />
              <span className="min-w-0">
                <span className="block truncate text-xs font-extrabold">Sincronizar</span>
                <span className="block truncate text-[10px] opacity-85 tabular-nums">
                  {pendingMutations} pendiente{pendingMutations === 1 ? "" : "s"}
                </span>
              </span>
            </span>
          </motion.button>
        ) : season && onSeasonPause ? (
          <motion.button
            type="button"
            variants={LIST_ITEM_VARIANTS}
            whileTap={reducedMotion ? undefined : { scale: 0.98 }}
            transition={MOTION_SPRINGS.snappy}
            onClick={() => onSeasonPause(!seasonPaused)}
            className={`flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left transition-colors touch-manipulation ${menuTile} ${focusRing}`}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              {seasonPaused ? (
                <Play className="size-4 shrink-0 opacity-85" aria-hidden />
              ) : (
                <Pause className="size-4 shrink-0 opacity-85" aria-hidden />
              )}
              <span className="min-w-0">
                <span className={`block truncate text-xs font-extrabold ${textPrimary}`}>
                  Efectos
                </span>
                <span className={`block truncate text-[10px] ${muted}`}>
                  {seasonPaused ? "En pausa" : "En movimiento"}
                </span>
              </span>
            </span>
          </motion.button>
        ) : (
          <motion.button
            type="button"
            variants={LIST_ITEM_VARIANTS}
            whileTap={reducedMotion ? undefined : { scale: 0.98 }}
            transition={MOTION_SPRINGS.snappy}
            onClick={() => {
              collapseIsland();
              setNewModalOpen(true);
            }}
            className={`flex min-h-12 cursor-pointer items-center justify-between gap-2 rounded-2xl px-3 py-2.5 text-left transition-colors touch-manipulation ${menuTile} ${focusRing}`}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <ClipboardPlus className="size-4 shrink-0 opacity-85" aria-hidden />
              <span className="min-w-0">
                <span className={`block truncate text-xs font-extrabold ${textPrimary}`}>
                  Nueva ficha
                </span>
                <span className={`block truncate text-[10px] ${muted}`}>Modal completo</span>
              </span>
            </span>
          </motion.button>
        )}
      </motion.div>

      <IslandMetaTools ui={ui} state={state} />

      <div className={`flex items-center justify-between gap-2 border-t pt-2.5 ${divider}`}>
        <button
          type="button"
          onClick={() => {
            collapseIsland();
            setNewModalOpen(true);
          }}
          className={`inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-3 py-2 text-xs font-bold touch-manipulation ${ghost} ${focusRing}`}
        >
          <ClipboardPlus className="size-3.5" aria-hidden />
          Formulario completo
        </button>
        <button
          type="button"
          onClick={() => {
            collapseIsland();
            logout();
          }}
          className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-bold transition-colors touch-manipulation ${dangerBtn} ${focusRing}`}
        >
          <LogOut className="size-3.5" aria-hidden />
          Salir
        </button>
      </div>
    </IslandExpandedPanel>
  );
}
