"use client";

import React from "react";
import { MotionConfig } from "framer-motion";
import { AppProvider } from "@/lib/store";
import { MetaSyncProvider } from "@/components/meta/MetaSyncProvider";
import { SpotifyMediaProvider } from "@/components/spotify/SpotifyMediaProvider";
import { SmoothScrollProvider } from "@/components/layout/SmoothScrollProvider";
import type { AuthSessionSnapshot } from "@/lib/auth/sessionSnapshot";

/** Contexto global sin envolver el slot de páginas en lógica extra de navegación. */
export function AppProviders({
  children,
  initialAuthSnapshot = null,
}: {
  children: React.ReactNode;
  initialAuthSnapshot?: AuthSessionSnapshot | null;
}) {
  return (
    <MotionConfig reducedMotion="user">
      <SmoothScrollProvider>
        <AppProvider initialAuthSnapshot={initialAuthSnapshot}>
          <MetaSyncProvider>
            <SpotifyMediaProvider>{children}</SpotifyMediaProvider>
          </MetaSyncProvider>
        </AppProvider>
      </SmoothScrollProvider>
    </MotionConfig>
  );
}
