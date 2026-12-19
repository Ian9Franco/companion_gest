"use client";

import { useSyncExternalStore } from "react";

const MOBILE_MQ = "(max-width: 1023.98px)";

export function useIslandMobileViewport(): boolean {
  return useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === "undefined") return () => {};
      const mq = window.matchMedia(MOBILE_MQ);
      mq.addEventListener("change", onStoreChange);
      return () => mq.removeEventListener("change", onStoreChange);
    },
    () =>
      typeof window !== "undefined"
        ? window.matchMedia(MOBILE_MQ).matches
        : false,
    () => false,
  );
}