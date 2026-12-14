"use client";

import React, { Suspense, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { AppProvider, useAppStore } from "@/lib/store";
import { EXPAND_PANEL_VARIANTS, PAGE_TRANSITION_VARIANTS } from "@/lib/motion/presets";
import { SidebarIsland } from "./SidebarIsland";
import { GlobalTopbar } from "./GlobalTopbar";
import { NewItemModal } from "./NewItemModal";
import { FloatingMediaPlayer } from "./FloatingMediaPlayer";
import { LoginGate } from "@/components/auth/LoginGate";

/**
 * Contenedor `<main>` + transición de página aislados en Suspense
 * para ser compatibles con Next.js 16 Cache Components (`usePathname`).
 */
function ShellMain({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const tasksBoard = pathname === "/tasks" || pathname === "/team";
  return (
    <main
      id="main-scroll-container"
      className={`flex-1 min-h-0 min-w-0 pt-4 lg:pr-1.5 ${tasksBoard ? "overflow-hidden" : "overflow-y-auto"}`}
    >
      <motion.div
        key={pathname}
        className={
          tasksBoard
            ? "flex h-full min-h-0 min-w-0 w-full flex-col"
            : "min-w-0 w-full"
        }
        variants={PAGE_TRANSITION_VARIANTS}
        initial="hidden"
        animate="visible"
      >
        {children}
      </motion.div>
    </main>
  );
}

function ShellContent({ children }: { children: React.ReactNode }) {
  const { currentUser, syncError, clearSyncError } = useAppStore();
  const router = useRouter();

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js?v=4", { scope: "/" }).catch(() => {
      // Ignorar si no está disponible en entorno dev restringido
    });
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
    <>
      <div className="h-dvh overflow-hidden w-full max-w-[100vw] bg-[var(--bg-canvas)] text-[var(--text-primary)] px-2.5 md:px-3.5 py-2.5 md:py-3.5 pb-[calc(7.25rem+env(safe-area-inset-bottom))] lg:pb-3.5 flex gap-3.5 md:gap-4">
        <Suspense fallback={<div className="hidden lg:block w-[220px] shrink-0" />}>
          <SidebarIsland />
        </Suspense>
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          <GlobalTopbar />
          <AnimatePresence>
            {syncError && (
              <motion.div
                key="sync-error-banner"
                variants={EXPAND_PANEL_VARIANTS}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="mt-2 rounded-2xl bg-[#FAD4C0] border border-[#F0B49B] px-3.5 py-2 flex items-center justify-between gap-3 text-xs font-semibold text-[#7C2D12]"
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
                className="flex-1 min-h-0 min-w-0 pt-4 lg:pr-1.5 overflow-y-auto"
              >
                {children}
              </main>
            }
          >
            <ShellMain>{children}</ShellMain>
          </Suspense>
        </div>
      </div>
      <NewItemModal />
      <FloatingMediaPlayer />
    </>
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
