"use client";

import React from "react";
import { MotionConfig } from "framer-motion";
import { AppProvider } from "@/lib/store";
import { MetaSyncProvider } from "@/components/meta/MetaSyncProvider";
import { SpotifyMediaProvider } from "@/components/spotify/SpotifyMediaProvider";
import { SmoothScrollProvider } from "@/components/layout/SmoothScrollProvider";

/** Contexto global sin envolver el slot de páginas en lógica extra de navegación. */
export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <SmoothScrollProvider>
        <AppProvider>
          <MetaSyncProvider>
            <SpotifyMediaProvider>{children}</SpotifyMediaProvider>
          </MetaSyncProvider>
        </AppProvider>
      </SmoothScrollProvider>
    </MotionConfig>
  );
}