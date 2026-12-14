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

function MobileHeaderToggle({
  manualHidden,
  onToggleManual,
}: {
  manualHidden: boolean;
  onToggleManual: () => void;
}) {
  return (
    <div className="lg:hidden flex justify-center pt-1 pb-0.5 shrink-0">
      <button
        type="button"
        onClick={onToggleManual}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-4 py-2 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] shadow-2xs cursor-pointer transition-colors touch-manipulation"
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
  );
}

function MobileTopbarChrome({ manualHidden }: { manualHidden: boolean }) {
  const { scrollHeaderHidden } = useMobileScrollChrome();
  const autoHidden = scrollHeaderHidden && !manualHidden;

  if (manualHidden) {
    return (
      <div className="hidden lg:block shrink-0">
        <GlobalTopbar />
      </div>
    );
  }

  return (
    <div
      className={`mobile-header-chrome shrink-0 z-20 ${autoHidden ? "mobile-header-scroll-hidden" : ""}`}
      aria-hidden={autoHidden}
    >
      <GlobalTopbar />
    </div>
  );
}

function ShellContent({ children }: { children: React.ReactNode }) {
  const { currentUser, syncError, clearSyncError, selectedFlavorId, activeFlavor } = useAppStore();
  const router = useRouter();
  const [mobileChromeHidden, setMobileChromeHidden] = useState(false);

  // Sincroniza el favicon de la pestaña:
  // - En login (!currentUser) o en Companion Base: `/favicon.ico` de Companion
  // - Dentro de otro flavor (Fanger, Palo Alto): su `.ico` dedicado
  useEffect(() => {
    if (typeof document === "undefined") return;
    const isFlavorSession = Boolean(currentUser && selectedFlavorId && selectedFlavorId !== "companion");
    const baseHref = isFlavorSession ? activeFlavor.favicon : "/favicon.ico";
    const cacheTag = isFlavorSession ? selectedFlavorId : "companion";
    const href = `${baseHref}?v=${cacheTag}`;

    // Reemplaza todos los <link rel*="icon"> existentes para forzar al navegador a refrescar el favicon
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
    <MobileScrollChromeProvider enabled>
      <div
        className={`h-dvh overflow-hidden w-full max-w-[100vw] bg-[var(--bg-canvas)] text-[var(--text-primary)] px-2.5 md:px-3.5 pt-[max(0.625rem,env(safe-area-inset-top))] pb-[calc(7.25rem+env(safe-area-inset-bottom))] lg:pt-3.5 lg:pb-3.5 flex gap-3.5 md:gap-4 ${
          mobileChromeHidden ? "mobile-chrome-hidden" : ""
        }`}
      >
        <Suspense fallback={<div className="hidden lg:block w-[220px] shrink-0" />}>
          <SidebarIsland />
        </Suspense>
        <div
          id="app-scroll-capture-root"
          className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden"
        >
          <MobileTopbarChrome manualHidden={mobileChromeHidden} />
          <MobileHeaderToggle
            manualHidden={mobileChromeHidden}
            onToggleManual={() => setMobileChromeHidden((v) => !v)}
          />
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
