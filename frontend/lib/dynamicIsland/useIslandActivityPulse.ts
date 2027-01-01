"use client";

import { useState } from "react";

const PULSE_GLOW_VARIANTS = new Set(["notification", "meta", "success"]);

/**
 * Emite un nuevo `pulseKey` únicamente ante eventos reales en segundo plano
 * (notificación entrante, sync Meta iniciado/finalizado), NO al abrir/cerrar
 * manualmente la Dynamic Island.
 */
export function useIslandActivityPulse(
  glowVariant: string,
  _expandedMode?: string | null,
  eventId?: string | number | null,
): number {
  const sig = `${glowVariant}:${eventId ?? ""}`;
  const isEvent = PULSE_GLOW_VARIANTS.has(glowVariant) || Boolean(eventId);
  const [state, setState] = useState<{ sig: string; pulseKey: number }>(() => ({
    sig,
    pulseKey: isEvent && eventId ? 1 : 0,
  }));

  if (state.sig !== sig) {
    setState({
      sig,
      pulseKey: isEvent ? state.pulseKey + 1 : state.pulseKey,
    });
  }

  return state.pulseKey;
}
