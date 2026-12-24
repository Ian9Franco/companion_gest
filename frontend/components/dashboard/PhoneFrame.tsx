"use client";

import React from "react";

interface PhoneFrameProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Marco de celular plano y sobrio, acorde a los tokens de la app.
 * Sin 3D ni reflejos. Pensado para entrar completo en el alto de la pantalla.
 */
export function PhoneFrame({ children, className = "" }: PhoneFrameProps) {
  return (
    <div
      className={`relative mx-auto flex flex-col w-full max-w-[330px] h-[min(640px,calc(100dvh-7.5rem))] max-h-[calc(100dvh-7.5rem)] rounded-[34px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-2.5 shadow-[var(--shadow-card)] ${className}`}
    >
      {/* Parlante / cámara plano */}
      <div className="shrink-0 flex items-center justify-center pb-2 pt-0.5" aria-hidden="true">
        <div className="flex items-center gap-1.5 rounded-full bg-[var(--bg-canvas-alt)] border border-[var(--border-subtle)] px-3 py-1">
          <span className="size-1.5 rounded-full bg-[var(--border-strong)]" />
          <span className="h-1 w-9 rounded-full bg-[var(--border-strong)]" />
        </div>
      </div>

      {/* Pantalla */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden rounded-[24px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)]">
        {children}
      </div>

      {/* Indicador inferior plano */}
      <div className="shrink-0 flex items-center justify-center pt-2 pb-0.5" aria-hidden="true">
        <span className="h-1 w-20 rounded-full bg-[var(--border-strong)]/80" />
      </div>
    </div>
  );
}
