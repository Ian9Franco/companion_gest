"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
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

function ResponsiveTopbar() {
  const { scrollHeaderHidden } = useMobileScrollChrome();
  return (
    <div className="responsive-topbar relative z-40 shrink-0" data-hidden={scrollHeaderHidden}>
      <div className="min-h-0 min-w-0" inert={scrollHeaderHidden}>
        <div className="responsive-topbar-inner">
          <GlobalTopbar />
        </div>
      </div>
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
  const fillsViewport = pathname === "/tasks" || pathname === "/team";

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
        className="app-shell-root flex h-dvh w-full max-w-[100vw] gap-4 bg-[var(--bg-canvas)] text-[var(--text-primary)] lg:p-3.5"
      >
        <SidebarIsland />
        <div
          id="app-scroll-capture-root"
          className="app-main-column relative flex-1 min-w-0 min-h-0 flex flex-col lg:overflow-hidden"
        >
          <ResponsiveTopbar />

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
              className={`main-scroll-surface min-h-0 min-w-0 flex-1 lg:pt-4 lg:pr-1.5 ${fillsViewport ? "overflow-hidden" : "overflow-y-auto"}`}
            >
              <div className={`mobile-scroll-pad min-w-0 w-full ${fillsViewport ? "mobile-viewport-panel flex h-full min-h-0 flex-col" : ""}`}>
                <RouteBody className={fillsViewport ? "flex min-h-0 min-w-0 flex-1 flex-col" : "min-w-0 w-full"}>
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