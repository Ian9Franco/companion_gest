"use client";

import React from "react";
import { ArrowUpRight } from "lucide-react";
import { edgeLightProps } from "@/components/ui/EdgeLight";

export interface GlassFolderCardProps {
  /** Nombre visible de la carpeta / espacio de Drive. */
  name: string;
  /** Color de acento del vidrio (ej. "#3B82F6"). */
  accent: string;
  /** Etiqueta secundaria (ej. "Todo el equipo", "Privado"). */
  subtitle: string;
  /** Icono pequeño que acompaña al subtítulo. */
  subtitleIcon?: React.ReactNode;
  /** Badge opcional (ej. "3 tareas"). */
  badge?: string;
  /** Acción al abrir la carpeta (usa caché existente de TeamDrive). */
  onClick: () => void;
}

/**
 * Carpeta estilo GlassFolder (vidrio esmerilado con hojas internas en abanico).
 * - Solo renderiza metadatos ya cacheados: nunca dispara requests extra en hover ni mount.
 * - Mantiene el borde luminoso reactivo al cursor (`EdgeLight`).
 * - Se adapta automáticamente a modo día / noche y flavors mediante variables CSS.
 */
export function GlassFolderCard({
  name,
  accent,
  subtitle,
  subtitleIcon,
  badge,
  onClick,
}: GlassFolderCardProps) {
  return (
    <button
      type="button"
      {...edgeLightProps()}
      onClick={onClick}
      className="ui-edge-light ui-row-control ui-selectable-surface group relative flex w-full cursor-pointer flex-col justify-between gap-3 overflow-hidden rounded-[22px] border border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)]/45 p-4 text-left motion-safe:transition-transform duration-200 ease-out motion-safe:hover:-translate-y-0.5"
    >
      {/* Cabecera: ícono de carpeta Glass 3D + flecha de apertura */}
      <div className="flex items-start justify-between gap-2 w-full">
        <div
          className="relative h-14 w-[72px] shrink-0 select-none"
          style={{ perspective: "600px" }}
          aria-hidden
        >
          {/* Pestaña / respaldo trasero de la carpeta */}
          <div
            className="absolute inset-x-0 bottom-0 top-2 rounded-[10px] border border-white/20 shadow-sm"
            style={{
              background: `linear-gradient(155deg, ${accent}cc 0%, ${accent}88 100%)`,
            }}
          />
          <div
            className="absolute left-0 top-0.5 h-3 w-8 rounded-t-[7px]"
            style={{ backgroundColor: `${accent}dd` }}
          />

          {/* Hojas internas (archivos cacheados) que se asoman en abanico al pasar el cursor */}
          <div className="absolute inset-x-2 bottom-1.5 top-2.5">
            <span className="absolute inset-x-0 top-1 h-8 origin-bottom rounded-[5px] border border-black/10 bg-white/90 shadow-xs transition-transform duration-300 ease-out group-hover:-translate-y-2.5 group-hover:-rotate-6" />
            <span className="absolute inset-x-0.5 top-0.5 h-8 origin-bottom rounded-[5px] border border-black/10 bg-white/95 shadow-xs transition-transform duration-300 ease-out group-hover:-translate-y-3 group-hover:rotate-3">
              <span className="mx-1.5 mt-2 block h-0.5 w-6 rounded-full bg-black/15" />
              <span className="mx-1.5 mt-1 block h-0.5 w-4 rounded-full bg-black/10" />
            </span>
          </div>

          {/* Solapa frontal de vidrio esmerilado con bisagra inferior */}
          <div
            className="absolute inset-x-0 bottom-0 h-[38px] origin-bottom rounded-[10px] border border-white/35 backdrop-blur-md shadow-[0_6px_14px_-6px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.5)] transition-transform duration-300 ease-out group-hover:[transform:rotateX(-22deg)]"
            style={{
              background: `linear-gradient(180deg, rgba(255,255,255,0.32) 0%, ${accent}55 100%)`,
            }}
          />
        </div>

        <span className="grid size-7 shrink-0 place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors group-hover:bg-[var(--text-primary)] group-hover:text-[var(--bg-surface)]">
          <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
        </span>
      </div>

      {/* Nombre + metadatos */}
      <div className="min-w-0 w-full space-y-1">
        <p className="truncate text-sm font-extrabold text-[var(--text-primary)]">
          {name}
        </p>
        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-semibold text-[var(--text-muted)]">
          <span className="inline-flex items-center gap-1">
            {subtitleIcon}
            {subtitle}
          </span>
          {badge && (
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
              {badge}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
