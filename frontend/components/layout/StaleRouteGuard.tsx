"use client";

import React, { useLayoutEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { RouteSectionSkeleton } from "./RouteSectionSkeleton";
import { routeMatchesPath } from "./RouteMarker";

function readActiveMarker(): string {
  if (typeof document === "undefined") return "";
  return (
    document.querySelector<HTMLElement>("#route-slot .route-root")?.getAttribute("data-route") ??
    ""
  );
}

/**
 * Drops stale page trees when the URL moved but the layout slot did not, and nudges the router.
 */
export function StaleRouteGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const targetPathRef = useRef(pathname);
  targetPathRef.current = pathname;
  const nudgesRef = useRef(0);
  const [mismatch, setMismatch] = useState(false);

  useLayoutEffect(() => {
    let cancelled = false;
    nudgesRef.current = 0;

    const nudge = () => {
      nudgesRef.current += 1;
      const n = nudgesRef.current;
      if (n === 1) router.refresh();
      else if (n <= 4) router.replace(targetPathRef.current);
      else if (typeof window !== "undefined") {
        window.location.assign(targetPathRef.current);
      }
    };

    const started = performance.now();

    const evaluate = () => {
      if (cancelled) return;
      const target = targetPathRef.current;
      const marker = readActiveMarker();
      if (!marker) {
        if (performance.now() - started < 150) {
          setMismatch(false);
          return;
        }
        setMismatch(true);
        nudge();
        return;
      }
      const stale = !routeMatchesPath(target, marker);
      setMismatch(stale);
      if (stale) nudge();
    };

    evaluate();
    const interval = window.setInterval(evaluate, 90);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [pathname, children, router]);

  if (mismatch) {
    return (
      <div id="route-slot" className="min-w-0 w-full" aria-busy>
        <RouteSectionSkeleton />
      </div>
    );
  }

  return <div id="route-slot">{children}</div>;
}