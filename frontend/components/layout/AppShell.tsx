"use client";

import React, { Suspense, useEffect } from "react";
import { MotionConfig } from "framer-motion";
import { AppProvider, useAppStore } from "@/lib/store";
import { SidebarIsland } from "./SidebarIsland";
import { GlobalTopbar } from "./GlobalTopbar";
import { NewItemModal } from "./NewItemModal";
import { LoginGate } from "@/components/auth/LoginGate";

function ShellContent({ children }: { children: React.ReactNode }) {
  const { currentUser } = useAppStore();

  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Ignorar si no está disponible en entorno dev restringido
      });
    }
  }, []);

  if (!currentUser) {
    return <LoginGate />;
  }

  return (
    <>
      <div className="min-h-screen lg:h-screen lg:overflow-hidden w-full bg-[var(--bg-canvas)] text-[var(--text-primary)] px-2.5 md:px-3.5 py-2.5 md:py-3.5 pb-24 lg:pb-3.5 flex gap-3.5 md:gap-4">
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
