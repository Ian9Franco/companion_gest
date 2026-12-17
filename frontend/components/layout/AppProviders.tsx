"use client";

import React from "react";
import { MotionConfig } from "framer-motion";
import { AppProvider } from "@/lib/store";
import { MetaSyncProvider } from "@/components/meta/MetaSyncProvider";
import { SpotifyMediaProvider } from "@/components/spotify/SpotifyMediaProvider";

/** Contexto global sin envolver el slot de páginas en lógica extra de navegación. */
export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <AppProvider>
        <MetaSyncProvider>
          <SpotifyMediaProvider>{children}</SpotifyMediaProvider>
        </MetaSyncProvider>
      </AppProvider>
    </MotionConfig>
  );
}