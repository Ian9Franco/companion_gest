"use client";

import { useState } from "react";
import { Camera, Loader2 } from "lucide-react";

type Props = {
  className?: string;
  label?: string;
  onResult?: (message: string, isError?: boolean) => void;
};

export function InstagramBatchSyncButton({
  className = "",
  label = "Sync IG (todos)",
  onResult,
}: Props) {
  const [busy, setBusy] = useState(false);

  async function runBatch() {
    if (busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/clients/instagram-organic/sync-all", {
        method: "POST",
        cache: "no-store",
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        synced?: number;
        total?: number;
        error?: string;
      };
      if (!res.ok) {
        onResult?.(data.error || "No se pudo sincronizar Instagram.", true);
        return;
      }
      onResult?.(
        `IG actualizado: ${data.synced ?? 0}/${data.total ?? 0} clientes (2 runs batch).`,
        false,
      );
    } catch {
      onResult?.("Error de conexión al sincronizar Instagram.", true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void runBatch()}
      title="Actualiza el caché de Instagram de todos los clientes del flavor usando 2 runs batch de Apify"
      className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-55 ${className}`}
    >
      {busy ? (
        <Loader2 className="size-3.5 animate-spin" aria-hidden />
      ) : (
        <Camera className="size-3.5" aria-hidden />
      )}
      <span>{busy ? "Sincronizando IG…" : label}</span>
    </button>
  );
}
