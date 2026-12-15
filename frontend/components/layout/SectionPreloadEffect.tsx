"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useAppStore } from "@/lib/store";
import { preloadAllSectionsIdle, preloadSectionJs } from "@/lib/sectionPreload";

/** Precarga chunks de secciones en idle tras sesión lista (sin tocar animaciones). */
export function SectionPreloadEffect() {
  const pathname = usePathname() || "/";
  const { hydrated, authReady, currentUser, currentUserId } = useAppStore();
  const sessionReady =
    hydrated && authReady && Boolean(currentUser || currentUserId);

  useEffect(() => {
    if (!sessionReady) return;
    preloadSectionJs(pathname);
    preloadAllSectionsIdle(pathname);
  }, [sessionReady, pathname]);

  return null;
}