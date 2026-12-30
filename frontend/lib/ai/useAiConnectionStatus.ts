"use client";

import { useEffect, useState } from "react";
import type { AiProviderId } from "@/lib/ai/providers/types";

export interface AiConnectionSnap {
  connected: boolean;
  provider: AiProviderId | null;
  modelId: string | null;
  credentialId: string | null;
  usageLabel: string;
}

const DISCONNECTED: AiConnectionSnap = {
  connected: false,
  provider: null,
  modelId: null,
  credentialId: null,
  usageLabel: "",
};

const cacheByFlavor = new Map<string, AiConnectionSnap>();

/**
 * Consulta liviana (cacheada por flavor) para saber si hay una API key de IA
 * activa (propia o compartida) y mostrar el acceso directo en el header / Dynamic Island.
 */
export function useAiConnectionStatus(flavorId: string | null | undefined): AiConnectionSnap {
  const key = flavorId ?? "default";
  const [state, setState] = useState<{ key: string; snap: AiConnectionSnap }>(() => ({
    key,
    snap: cacheByFlavor.get(key) ?? DISCONNECTED,
  }));

  useEffect(() => {
    if (!flavorId) return;
    let cancelled = false;
    fetch("/api/ai/credentials", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            ok?: boolean;
            credentials?: Array<{
              id: string;
              provider: AiProviderId;
              modelId: string;
              enabled: boolean;
              isMine?: boolean;
              ownerName?: string;
            }>;
          } | null,
        ) => {
          if (cancelled || !data?.ok) return;
          const list = data.credentials ?? [];
          const active =
            list.find((c) => c.enabled && c.isMine) ??
            list.find((c) => c.enabled) ??
            null;
          const snap: AiConnectionSnap = active
            ? {
                connected: true,
                provider: active.provider,
                modelId: active.modelId,
                credentialId: active.id,
                usageLabel: active.isMine
                  ? `Usando tu API (${active.provider} · ${active.modelId})`
                  : `Usando API de ${active.ownerName ?? "Equipo"} (${active.provider} · ${active.modelId})`,
              }
            : DISCONNECTED;
          cacheByFlavor.set(key, snap);
          setState({ key, snap });
        },
      )
      .catch(() => {
        /* keep disconnected */
      });
    return () => {
      cancelled = true;
    };
  }, [flavorId, key]);

  return state.key === key ? state.snap : (cacheByFlavor.get(key) ?? DISCONNECTED);
}
