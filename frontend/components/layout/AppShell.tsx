"use client";

import React, { Suspense, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { ChevronDown, ChevronUp } from "lucide-react";
import { AppProvider, useAppStore } from "@/lib/store";
import { EXPAND_PANEL_VARIANTS, PAGE_TRANSITION_VARIANTS } from "@/lib/motion/presets";
import { SidebarIsland } from "./SidebarIsland";
import { GlobalTopbar } from "./GlobalTopbar";
import { NewItemModal } from "./NewItemModal";
import { FloatingMediaPlayer } from "./FloatingMediaPlayer";
import { LoginGate } from "@/components/auth/LoginGate";
import {
  MobileScrollChromeProvider,
  useMobileScrollChrome,
} from "./MobileScrollChromeContext";

/**
 * Contenedor `<main>` + transición de página aislados en Suspense
 * para ser compatibles con Next.js 16 Cache Components (`usePathname`).
 */
function ShellMain({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const tasksBoard = pathname === "/tasks" || pathname === "/team";

  useEffect(() => {
    window.dispatchEvent(new Event("companion-mobile-scroll-rebind"));
  }, [pathname]);

  return (
    <main
      id="main-scroll-container"
      className={`main-scroll-surface lg:flex-1 lg:min-h-0 lg:min-w-0 lg:pt-4 lg:pr-1.5 ${
        tasksBoard
          ? "max-lg:overflow-hidden lg:overflow-hidden"
          : "max-lg:overflow-y-auto lg:overflow-y-auto"
      }`}
    >
      <motion.div
        key={pathname}
        className={`mobile-scroll-pad min-w-0 w-full lg:p-0 ${
          tasksBoard
            ? "flex h-full min-h-0 min-w-0 w-full flex-col max-lg:min-h-[100%]"
            : ""
        }`}
        variants={PAGE_TRANSITION_VARIANTS}
        initial="hidden"
        animate="visible"
      >
        {children}
      </motion.div>
    </main>
  );
}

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

function ShellContent({ children }: { children: React.ReactNode }) {
  const { currentUser, syncError, clearSyncError, selectedFlavorId, activeFlavor } = useAppStore();
  const router = useRouter();
  const [mobileChromeHidden, setMobileChromeHidden] = useState(false);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const isFlavorSession = Boolean(currentUser && selectedFlavorId && selectedFlavorId !== "companion");
    const baseHref = isFlavorSession ? activeFlavor.favicon : "/favicon.ico";
    const cacheTag = isFlavorSession ? selectedFlavorId : "companion";
    const href = `${baseHref}?v=${cacheTag}`;

    document
      .querySelectorAll<HTMLLinkElement>("link[rel='icon'], link[rel='shortcut icon']")
      .forEach((el) => el.remove());

    const iconLink = document.createElement("link");
    iconLink.rel = "icon";
    iconLink.type = "image/x-icon";
    iconLink.href = href;
    document.head.appendChild(iconLink);

    const shortcutLink = document.createElement("link");
    shortcutLink.rel = "shortcut icon";
    shortcutLink.type = "image/x-icon";
    shortcutLink.href = href;
    document.head.appendChild(shortcutLink);

    document.title = isFlavorSession
      ? `${activeFlavor.agencyName} · companion_gest`
      : "Companion Gest";
  }, [currentUser, selectedFlavorId, activeFlavor.agencyName, activeFlavor.favicon]);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js?v=4", { scope: "/" }).catch(() => {});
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

  if (!currentUser) {
    return <LoginGate />;
  }

  return (
    <MobileScrollChromeProvider enabled>
      <div
        className={`app-shell-root h-dvh w-full max-w-[100vw] bg-[var(--bg-canvas)] text-[var(--text-primary)] flex gap-3.5 md:gap-4 px-2.5 md:px-3.5 py-2.5 md:py-3.5 max-lg:px-0 max-lg:py-0 max-lg:gap-0 ${
          mobileChromeHidden ? "mobile-chrome-hidden" : ""
        }`}
      >
        <Suspense fallback={<div className="hidden lg:block w-[220px] shrink-0" />}>
          <SidebarIsland />
        </Suspense>

        <div
          id="app-scroll-capture-root"
          className="app-main-column relative flex-1 min-w-0 min-h-0 flex flex-col lg:overflow-hidden"
        >
          <DesktopTopbar />
          <MobileChromeOverlays
            manualHidden={mobileChromeHidden}
            onToggleManual={() => setMobileChromeHidden((v) => !v)}
          />

          <div className="max-lg:absolute max-lg:inset-0 max-lg:flex max-lg:flex-col max-lg:min-h-0">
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
            <Suspense
              fallback={
                <main
                  id="main-scroll-container"
                  className="main-scroll-surface lg:flex-1 lg:min-h-0 lg:min-w-0 lg:pt-4 lg:pr-1.5 lg:overflow-y-auto"
                >
                  <div className="mobile-scroll-pad">{children}</div>
                </main>
              }
            >
              <ShellMain>{children}</ShellMain>
            </Suspense>
          </div>
        </div>
      </div>
      <NewItemModal />
      <FloatingMediaPlayer />
    </MobileScrollChromeProvider>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <ShellContent>{children}</ShellContent>
      </AppProvider>
    </MotionConfig>
  );
}