"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";

export default function ClientDossierRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[clients/[id]] render error:", error.message, error.stack, error.digest);
  }, [error]);

  return (
    <div className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-8 max-w-lg mx-auto text-center space-y-4">
      <AlertTriangle className="w-10 h-10 text-amber-600 mx-auto" aria-hidden />
      <h1 className="font-editorial text-xl font-bold text-[var(--text-primary)]">
        No pudimos cargar esta ficha de cliente
      </h1>
      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
        Hubo un problema al mostrar los datos guardados de este cliente (enlaces, dossier o
        servicios). El equipo ya puede ver el detalle en la consola del navegador. Probá recargar o
        volver al listado.
      </p>
      {error.digest ? (
        <p className="text-[10px] font-mono text-[var(--text-muted)]">Ref: {error.digest}</p>
      ) : null}
      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-full bg-[var(--accent-primary)] text-white px-4 py-2 text-xs font-bold cursor-pointer"
        >
          Reintentar
        </button>
        <Link
          href="/clients"
          className="rounded-full border border-[var(--border-subtle)] px-4 py-2 text-xs font-bold text-[var(--text-primary)]"
        >
          Volver a Clientes
        </Link>
      </div>
    </div>
  );
}