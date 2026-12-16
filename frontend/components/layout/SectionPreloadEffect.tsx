"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/lib/store";
import { preloadMenu } from "@/lib/sectionPreload";

/** Precarga chunks de secciones en idle tras sesión lista (sin tocar animaciones). */
export function SectionPreloadEffect() {
  const router = useRouter();
  const { hydrated, authReady, currentUser, currentUserId, selectedFlavorId } = useAppStore();
  const sessionReady =
    hydrated && authReady && Boolean(currentUser || currentUserId);

  useEffect(() => {
    if (!sessionReady) return;
    if (!navigator.onLine || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const links = document.querySelectorAll<HTMLAnchorElement>("a[data-section-link]");
    return preloadMenu(Array.from(links, (link) => link.pathname), (href) => router.prefetch(href));
  }, [sessionReady, router, selectedFlavorId]);

  return null;
}