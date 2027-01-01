"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import { useAppStore } from "@/lib/store";
import { EXPAND_PANEL_VARIANTS, useSurfaceMotion } from "@/lib/motion/presets";
import { useDrawerPushOffset } from "@/lib/motion/drawerPush";
import { useSeasonalEvent } from "@/lib/seasonalEvents";
import { SidebarIsland } from "./SidebarIsland";
import { GlobalTopbar } from "./GlobalTopbar";
import { NewItemModal } from "./NewItemModal";
import { GlobalAiPromptDrawer } from "@/components/ai/GlobalAiPromptDrawer";
import { AiAgentSessionDrawer } from "@/components/ai/AiAgentSessionDrawer";
import { GlobalRightDock } from "./GlobalRightDock";
import { FloatingMediaPlayer } from "./FloatingMediaPlayer";
import { GlobalInstagramPhonePreview } from "@/components/clients/InstagramPhonePreview";
import { GlobalDrivePreviewWindows } from "@/components/team/GlobalDrivePreviewWindows";
import { CompanionTourProvider } from "@/components/tour/CompanionTourProvider";
import { GlobalThemedTooltip } from "@/components/ui/GlobalThemedTooltip";
import { RouteBody } from "./RouteBody";
import { SectionPreloadEffect } from "./SectionPreloadEffect";
import { AmbientBackgroundStage } from "./AmbientBackgroundStage";
import { useLiquidGlassTheme } from "@/lib/liquidGlassTheme";
import { useAmbientBackgroundMode } from "@/lib/ambientBackgroundMode";
import { MobileScrollChromeProvider } from "./MobileScrollChromeContext";
import { applyFlavorFavicon, flavorFaviconHref } from "@/lib/flavorFavicon";
import { type SidebarSide, useSidebarSide } from "@/lib/sidebarDock";
import { useActivityTracker } from "@/lib/activity/useActivityTracker";
import { TelemetryConsentGate } from "@/components/auth/TelemetryConsentModal";

function ResponsiveTopbar(props: React.ComponentProps<typeof GlobalTopbar>) {
  return (
    <div className="responsive-topbar shrink-0 lg:relative lg:z-40">
      <div className="responsive-topbar-inner">
        <GlobalTopbar {...props} />
      </div>
    </div>
  );
}

/**
 * Chrome del dashboard (sidebar, topbar, modales). El contenido de ruta (`children`)
 * llega desde un layout servidor como hermano serializado, no desde un único AppShell raíz.
 */
export function DashboardChrome({ children }: { children: React.ReactNode }) {
  const {
    currentUser,
    currentUserId,
    syncError,
    clearSyncError,
    selectedFlavorId,
    activeFlavor,
  } = useAppStore();
  const router = useRouter();
  const pathname = usePathname();
  const season = useSeasonalEvent();
  const [paused, setPaused] = React.useState(false);
  const [telemetryOptIn, setTelemetryOptIn] = React.useState(false);
  const [sidebarSide, setSidebarSide] = useSidebarSide();
  const [sidebarExpanded, setSidebarExpanded] = React.useState(false);
  const [dragPreviewSide, setDragPreviewSide] = React.useState<SidebarSide | null>(null);
  // Aplica `data-glass-theme="on"` al montar si el usuario activó el theme Liquid Glass
  useLiquidGlassTheme();
  const surfaceMotion = useSurfaceMotion();
  const drawerPushPx = useDrawerPushOffset();
  const { isAsciiLiquid } = useAmbientBackgroundMode();
  const activeUid = currentUser?.id ?? currentUserId ?? null;
  // Telemetría operativa hacia Copenhagen (solo activa cuando el usuario dio consentimiento)
  useActivityTracker(Boolean(activeUid && telemetryOptIn));
  const fillsViewport =
    pathname === "/tasks" || pathname === "/team" || pathname === "/planner";

  useEffect(() => {
    window.dispatchEvent(new Event("companion-mobile-scroll-rebind"));
  }, [pathname]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const inAppShell = Boolean(currentUser || currentUserId);
    const isFlavorSession = Boolean(
      inAppShell && selectedFlavorId && selectedFlavorId !== "companion"
    );
    const href = flavorFaviconHref(
      selectedFlavorId,
      activeFlavor.favicon,
      inAppShell
    );
    applyFlavorFavicon(href);

    document.title = isFlavorSession
      ? `${activeFlavor.agencyName} · companion_gest`
      : "Companion Gest";
  }, [
    pathname,
    currentUser,
    currentUserId,
    selectedFlavorId,
    activeFlavor.agencyName,
    activeFlavor.favicon,
  ]);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register("/sw.js?v=6", { scope: "/" }).catch((error) => {
        console.warn("[service-worker] register failed", error);
      });
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    const onMessage = (event: MessageEvent) => {
      const url = event.data?.url;
      if (event.data?.type !== "navigate" || typeof url !== "string") return;
      router.push(url);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [router]);

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const syncKeyboard = () => {
      const overlap = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      document.documentElement.style.setProperty("--keyboard-overlap", `${Math.round(overlap)}px`);
      document.documentElement.classList.toggle("keyboard-open", overlap > 80);
    };
    viewport.addEventListener("resize", syncKeyboard);
    viewport.addEventListener("scroll", syncKeyboard);
    return () => {
      viewport.removeEventListener("resize", syncKeyboard);
      viewport.removeEventListener("scroll", syncKeyboard);
    };
  }, []);

  return (
    <MobileScrollChromeProvider enabled>
      <SectionPreloadEffect />
      <LayoutGroup id="app-shell-layout">
      <div
        data-season={season}
        data-sidebar-side={sidebarSide}
        data-sidebar-expanded={sidebarExpanded ? "1" : "0"}
        data-drawer-pushed={drawerPushPx > 0 ? "1" : "0"}
        data-motion-mode={surfaceMotion.mode}
        style={
          drawerPushPx > 0
            ? ({ "--drawer-push-offset": `${drawerPushPx}px` } as React.CSSProperties)
            : undefined
        }
        className={`app-shell-root relative flex h-dvh w-full max-w-[100vw] gap-3 xl:gap-4 bg-[var(--bg-canvas)] text-[var(--text-primary)] lg:overflow-hidden lg:p-3 xl:p-3.5 transition-[gap,padding] duration-300 ${
          sidebarSide === "right" ? "lg:flex-row-reverse" : "lg:flex-row"
        }`}
      >
        <AmbientBackgroundStage isAsciiLiquid={isAsciiLiquid} paused={paused} />
        <AnimatePresence>
          {dragPreviewSide && (
            <motion.div
              key={`dock-preview-${dragPreviewSide}`}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className={`pointer-events-none hidden lg:flex fixed top-3.5 bottom-3.5 w-[236px] z-50 rounded-[24px] border-2 border-dashed border-[var(--ui-accent-ink)] bg-[var(--ui-accent-soft)]/80 backdrop-blur-[2px] items-center justify-center ${
                dragPreviewSide === "right" ? "right-3.5" : "left-3.5"
              }`}
            >
              <span className="ui-action rounded-full px-3.5 py-1.5 text-xs font-extrabold shadow-[var(--shadow-float)]">
                Soltar a la {dragPreviewSide === "right" ? "derecha" : "izquierda"}
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        <SidebarIsland
          season={season}
          effectsPaused={paused}
          onPause={setPaused}
          side={sidebarSide}
          onSideChange={setSidebarSide}
          onDragPreviewSide={setDragPreviewSide}
          onExpandedChange={setSidebarExpanded}
        />
        <div
          id="app-scroll-capture-root"
          className="app-main-column relative z-10 flex-1 min-w-0 min-h-0 flex flex-col"
        >
          <ResponsiveTopbar paused={paused} onPause={setPaused} />

          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <AnimatePresence>
              {syncError && (
                <motion.div
                  key="sync-error-banner"
                  variants={EXPAND_PANEL_VARIANTS}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="max-lg:shrink-0 max-lg:z-20 max-lg:mx-2.5 max-lg:mt-2 lg:mt-2 rounded-2xl bg-[#FAD4C0] border border-[#F0B49B] px-3.5 py-2 flex items-center justify-between gap-3 text-xs font-semibold text-[#7C2D12]"
                >
                  <span>{syncError}</span>
                  <button
                    type="button"
                    onClick={clearSyncError}
                    className="rounded-lg bg-white/75 hover:bg-white px-2.5 py-1 text-[11px] font-bold text-[#7C2D12] cursor-pointer shrink-0"
                  >
                    Cerrar
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
            <main
              id="main-scroll-container"
              className={`main-scroll-surface min-h-0 min-w-0 max-w-full flex-1 overflow-x-clip lg:pt-4 lg:pl-0 lg:pr-1.5 ${fillsViewport ? "overflow-y-auto lg:overflow-y-hidden" : "overflow-y-auto"}`}
            >
              <div
                className={`mobile-scroll-pad main-container-shell min-w-0 w-full max-w-full overflow-x-clip ${fillsViewport ? "mobile-viewport-panel lg:flex lg:h-full lg:min-h-0 lg:flex-col" : ""}`}
              >
                <RouteBody className={fillsViewport ? "min-w-0 w-full lg:flex lg:min-h-0 lg:flex-1 lg:flex-col" : "min-w-0 w-full"}>
                  {children}
                </RouteBody>
              </div>
            </main>
          </div>
        </div>
      </div>
      </LayoutGroup>
      <NewItemModal />
      <GlobalAiPromptDrawer />
      <AiAgentSessionDrawer />
      <GlobalRightDock />
      <FloatingMediaPlayer />
      <GlobalInstagramPhonePreview />
      <GlobalDrivePreviewWindows />
      <GlobalThemedTooltip />
      <TelemetryConsentGate userId={activeUid} onConsentChange={setTelemetryOptIn} />
      <CompanionTourProvider>{null}</CompanionTourProvider>
    </MobileScrollChromeProvider>
  );
}