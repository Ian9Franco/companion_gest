"use client";

import React, { useEffect, useState } from "react";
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

function ShellContent({ children }: { children: React.ReactNode }) {
  const { currentUser, currentUserId, syncError, clearSyncError, selectedFlavorId, activeFlavor } =
    useAppStore();
  const sessionReady = Boolean(currentUser || currentUserId);
  const router = useRouter();
  const pathname = usePathname();
  const tasksBoard = pathname === "/tasks" || pathname === "/team";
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

  useEffect(() => {
    if (!sessionReady) return;
    const navPaths = ["/", "/planner", "/clients", "/tasks", "/resources", "/team", "/commissions"];
    const schedule =
      typeof window.requestIdleCallback === "function"
        ? (cb: () => void) => window.requestIdleCallback(cb, { timeout: 2500 })
        : (cb: () => void) => window.setTimeout(cb, 1200);
    const cancel =
      typeof window.cancelIdleCallback === "function"
        ? (id: number) => window.cancelIdleCallback(id)
        : (id: number) => window.clearTimeout(id);
    const idleId = schedule(() => {
      for (const href of navPaths) router.prefetch(href);
    });
    return () => cancel(idleId as number);
  }, [sessionReady, router]);

  if (!sessionReady) {
    return <LoginGate />;
  }

  return (
    <>
      <div
        className={`h-dvh overflow-hidden w-full max-w-[100vw] bg-[var(--bg-canvas)] text-[var(--text-primary)] px-2.5 md:px-3.5 py-2.5 md:py-3.5 pb-[calc(7.25rem+env(safe-area-inset-bottom))] lg:pb-3.5 flex gap-3.5 md:gap-4 ${
          mobileChromeHidden ? "mobile-chrome-hidden" : ""
        }`}
      >
        <SidebarIsland />
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          <div className={mobileChromeHidden ? "hidden lg:block" : ""}>
            <GlobalTopbar />
          </div>
          {/* Control móvil para ocultar/mostrar barra superior y encabezado fijo */}
          <div className="lg:hidden flex justify-center pt-1 pb-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setMobileChromeHidden((v) => !v)}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-3 py-0.5 text-[10px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] shadow-2xs cursor-pointer transition-colors"
            >
              {mobileChromeHidden ? (
                <>
                  <ChevronDown className="w-3 h-3" />
                  <span>Mostrar cabecera y filtros</span>
                </>
              ) : (
                <>
                  <ChevronUp className="w-3 h-3" />
                  <span>Ocultar cabecera</span>
                </>
              )}
            </button>
          </div>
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
              initial={false}
              animate="visible"
            >
              {children}
            </motion.div>
          </main>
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
