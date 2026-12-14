"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * Next 16 can update `window.location` before the App Router commits (pathname + RSC slot).
 * When the address bar and `usePathname()` disagree, call `router.replace` with the browser URL.
 */
export function RouterLocationReconciler() {
  const pathname = usePathname();
  const router = useRouter();
  const inflight = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const browserPath = () => window.location.pathname;

    const reconcile = () => {
      const browser = browserPath();
      if (browser === pathname || inflight.current) return;
      inflight.current = true;
      const next = `${browser}${window.location.search}${window.location.hash}`;
      router.replace(next);
      window.setTimeout(() => {
        inflight.current = false;
      }, 800);
    };

    const onPointerUp = () => window.setTimeout(reconcile, 0);
    window.addEventListener("popstate", reconcile);
    document.addEventListener("pointerup", onPointerUp, true);

    return () => {
      window.removeEventListener("popstate", reconcile);
      document.removeEventListener("pointerup", onPointerUp, true);
    };
  }, [pathname, router]);

  return null;
}