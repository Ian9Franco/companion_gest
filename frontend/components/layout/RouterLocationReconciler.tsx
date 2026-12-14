"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * Next 16 can update `window.location` before the App Router commits (pathname + RSC slot).
 * When the address bar and `usePathname()` disagree, force `router.replace` to the browser URL.
 */
export function RouterLocationReconciler() {
  const pathname = usePathname();
  const router = useRouter();
  const lastRepair = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const browserLocation = () =>
      `${window.location.pathname}${window.location.search}${window.location.hash}`;

    const reconcile = () => {
      const target = browserLocation();
      const current = `${pathname}${window.location.search}${window.location.hash}`;
      if (target === current || target === lastRepair.current) return;
      lastRepair.current = target;
      router.replace(target);
    };

    const onClick = () => window.setTimeout(reconcile, 0);
    window.addEventListener("popstate", reconcile);
    document.addEventListener("click", onClick, true);

    const interval = window.setInterval(reconcile, 400);

    return () => {
      window.removeEventListener("popstate", reconcile);
      document.removeEventListener("click", onClick, true);
      window.clearInterval(interval);
    };
  }, [pathname, router]);

  useEffect(() => {
    lastRepair.current = null;
  }, [pathname]);

  return null;
}