"use client";

import React, { useLayoutEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { RouteSectionSkeleton } from "./RouteSectionSkeleton";
import { routeMatchesPath } from "./RouteMarker";

let routeGuardGeneration = 0;

function readActiveMarker(): string {
  if (typeof document === "undefined") return "";
  return (
    document.querySelector<HTMLElement>("#route-slot .route-root")?.getAttribute("data-route") ??
    ""
  );
}

/**
 * Hides a stale layout slot until `data-route` matches the URL. Recovery nudges are deferred and
 * cancelled whenever the user navigates again so a new tap wins over an in-flight recovery.
 */
export function StaleRouteGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  const [mismatch, setMismatch] = useState(false);

  useLayoutEffect(() => {
    const generation = ++routeGuardGeneration;
    const intendedPath = pathname;
    let cancelled = false;
    const started = performance.now();
    const timers: number[] = [];

    const schedule = (ms: number, fn: () => void) => {
      timers.push(
        window.setTimeout(() => {
          if (cancelled || generation !== routeGuardGeneration) return;
          if (pathnameRef.current !== intendedPath) return;
          fn();
        }, ms)
      );
    };

    setMismatch(false);

    const evaluate = (): boolean => {
      if (cancelled || generation !== routeGuardGeneration) return false;
      if (pathnameRef.current !== intendedPath) return false;

      const marker = readActiveMarker();
      if (!marker) {
        if (performance.now() - started < 120) {
          setMismatch(false);
          return false;
        }
        setMismatch(true);
        return true;
      }

      const stale = !routeMatchesPath(intendedPath, marker);
      setMismatch(stale);
      return stale;
    };

    schedule(60, evaluate);
    schedule(150, evaluate);

    schedule(240, () => {
      if (!evaluate()) return;
      router.refresh();
    });

    schedule(520, () => {
      const marker = readActiveMarker();
      if (marker && !routeMatchesPath(intendedPath, marker)) {
        router.replace(intendedPath);
      }
    });

    schedule(1100, () => {
      const marker = readActiveMarker();
      if (marker && !routeMatchesPath(intendedPath, marker)) {
        window.location.assign(intendedPath);
      }
    });

    return () => {
      cancelled = true;
      for (const id of timers) window.clearTimeout(id);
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