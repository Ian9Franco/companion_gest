"use client";

import React, { Suspense, useEffect } from "react";
import { useRouter } from "next/navigation";
import { MotionConfig } from "framer-motion";
import { AppProvider, useAppStore } from "@/lib/store";
import { SidebarIsland } from "./SidebarIsland";
import { GlobalTopbar } from "./GlobalTopbar";
import { NewItemModal } from "./NewItemModal";
import { LoginGate } from "@/components/auth/LoginGate";

function ShellContent({ children }: { children: React.ReactNode }) {
  const { currentUser } = useAppStore();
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
      <div className="min-h-screen lg:h-screen lg:overflow-hidden w-full max-w-[100vw] bg-[var(--bg-canvas)] text-[var(--text-primary)] px-2.5 md:px-3.5 py-2.5 md:py-3.5 pb-[calc(7.25rem+env(safe-area-inset-bottom))] lg:pb-3.5 flex gap-3.5 md:gap-4">
        <Suspense fallback={<div className="hidden lg:block w-[220px] shrink-0" />}>
          <SidebarIsland />
        </Suspense>
        <div className="flex-1 min-w-0 flex flex-col lg:h-full lg:overflow-hidden">
          <GlobalTopbar />
          <main
            id="main-scroll-container"
            className="flex-1 pt-4 lg:overflow-y-auto lg:pr-1.5"
          >
            {children}
          </main>
        </div>
      </div>
      <NewItemModal />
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
