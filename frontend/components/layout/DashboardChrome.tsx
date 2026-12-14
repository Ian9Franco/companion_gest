"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { EXPAND_PANEL_VARIANTS } from "@/lib/motion/presets";
import { SidebarIsland } from "./SidebarIsland";
import { GlobalTopbar } from "./GlobalTopbar";
import { NewItemModal } from "./NewItemModal";
import { FloatingMediaPlayer } from "./FloatingMediaPlayer";
import { RouteBody } from "./RouteBody";
import {
  MobileScrollChromeProvider,
  useMobileScrollChrome,
} from "./MobileScrollChromeContext";

function MobileChromeOverlays({
  manualHidden,
  onToggleManual,
}: {
  manualHidden: boolean;
  onToggleManual: () => void;
}) {
  const { scrollHeaderHidden } = useMobileScrollChrome();
  const autoHidden = scrollHeaderHidden && !manualHidden;
  const topbarHidden = manualHidden || autoHidden;
  const toggleHidden = autoHidden;

  return (
    <div
      className="lg:hidden mobile-chrome-stack pointer-events-none fixed inset-x-0 top-0 z-30"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div
        className={`mobile-header-chrome pointer-events-none px-2.5 md:px-3.5 ${
          topbarHidden ? "mobile-header-scroll-hidden" : ""
        }`}
        aria-hidden={topbarHidden}
      >
        <div className="pointer-events-auto bg-transparent">
          {!manualHidden && <GlobalTopbar />}
        </div>
      </div>

      <div
        className={`mobile-header-toggle flex justify-center pt-1 pb-0.5 px-2.5 ${
          toggleHidden ? "mobile-header-scroll-hidden" : ""
        } ${manualHidden ? "mobile-header-toggle-pinned" : ""}`}
      >
        <button
          type="button"
          onClick={onToggleManual}
          className="pointer-events-auto inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[var(--bg-surface)]/90 backdrop-blur-md border border-[var(--border-subtle)] px-4 py-2 text-[11px] font-bold text-[var(--text-secondary)] shadow-2xs cursor-pointer touch-manipulation"
        >
          {manualHidden ? (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Mostrar cabecera y filtros</span>
            </>
          ) : (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Ocultar cabecera</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

function DesktopTopbar() {
  return (
    <div className="hidden lg:block shrink-0">
      <GlobalTopbar />
    </div>
  );
}

/**
 * Chrome del dashboard (sidebar, topbar, modales). El contenido de ruta (`children`)
 * llega desde un layout servidor como hermano serializado, no desde un único AppShell raíz.
 */
export function DashboardChrome({ children }: { children: React.ReactNode }) {
  const { currentUser, syncError, clearSyncError, selectedFlavorId, activeFlavor } =
    useAppStore();
  const router = useRouter();
  const pathname = usePathname();
  const tasksBoard = pathname === "/tasks" || pathname === "/team";
  const [mobileChromeHidden, setMobileChromeHidden] = useState(false);

  useEffect(() => {
    window.dispatchEvent(new Event("companion-mobile-scroll-rebind"));
  }, [pathname]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const isFlavorSession = Boolean(
      currentUser && selectedFlavorId && selectedFlavorId !== "companion"
    );
    const baseHref = isFlavorSession ? activeFlavor.favicon : "/favicon.ico";
    const cacheTag = isFlavorSession ? selectedFlavorId : "companion";
    const href = `${baseHref}?v=${cacheTag}`;

    // Next/React own the metadata <link> nodes (hoisted to <head>): detaching them makes React
    // throw `removeChild` of null on the next route commit, which aborts the navigation. Only
    // retarget their href; create our own node only when none exists.
    for (const rel of ["icon", "shortcut icon"]) {
      const existing = document.head.querySelector<HTMLLinkElement>(`link[rel='${rel}']`);
      if (existing) {
        if (existing.getAttribute("href") !== href) existing.setAttribute("href", href);
        continue;
      }
      const created = document.createElement("link");
      created.rel = rel;
      created.type = "image/x-icon";
      created.href = href;
      created.dataset.companionIcon = "true";
      document.head.appendChild(created);
    }

    document.title = isFlavorSession
      ? `${activeFlavor.agencyName} · companion_gest`
      : "Companion Gest";
  }, [currentUser, selectedFlavorId, activeFlavor.agencyName, activeFlavor.favicon]);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register("/sw.js?v=5", { scope: "/" }).catch(() => {});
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
      <div
        className={`app-shell-root h-dvh w-full max-w-[100vw] bg-[var(--bg-canvas)] text-[var(--text-primary)] flex gap-3.5 md:gap-4 px-2.5 md:px-3.5 py-2.5 md:py-3.5 max-lg:px-0 max-lg:py-0 max-lg:gap-0 ${
          mobileChromeHidden ? "mobile-chrome-hidden" : ""
        }`}
      >
        <SidebarIsland />
        <div
          id="app-scroll-capture-root"
          className="app-main-column relative flex-1 min-w-0 min-h-0 flex flex-col lg:overflow-hidden"
        >
          <DesktopTopbar />
          <MobileChromeOverlays
            manualHidden={mobileChromeHidden}
            onToggleManual={() => setMobileChromeHidden((v) => !v)}
          />

          <div className="max-lg:absolute max-lg:inset-0 flex flex-col min-h-0 lg:flex-1 lg:min-w-0">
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
              className={`main-scroll-surface lg:flex-1 lg:min-h-0 lg:min-w-0 lg:pt-4 lg:pr-1.5 ${
                tasksBoard
                  ? "max-lg:overflow-hidden lg:overflow-hidden"
                  : "max-lg:overflow-y-auto lg:overflow-y-auto"
              }`}
            >
              <div
                className={`mobile-scroll-pad min-w-0 w-full lg:p-0 ${
                  tasksBoard ? "flex h-full min-h-0 min-w-0 w-full flex-col max-lg:min-h-[100%]" : ""
                }`}
              >
                <RouteBody
                  className={
                    tasksBoard
                      ? "flex h-full min-h-0 min-w-0 w-full flex-col"
                      : "min-w-0 w-full"
                  }
                >
                  {children}
                </RouteBody>
              </div>
            </main>
          </div>
        </div>
      </div>
      <NewItemModal />
      <FloatingMediaPlayer />
    </MobileScrollChromeProvider>
  );
}