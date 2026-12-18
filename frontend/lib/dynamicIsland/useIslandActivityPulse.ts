"use client";

import { useEffect, useRef, useState } from "react";

/** Incrementa un contador cuando cambia la actividad visible (glow / modo). */
export function useIslandActivityPulse(
  glowVariant: string,
  expandedMode: string | null,
): number {
  const [pulseKey, setPulseKey] = useState(0);
  const mounted = useRef(false);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    setPulseKey((k) => k + 1);
  }, [glowVariant, expandedMode]);

  return pulseKey;
}