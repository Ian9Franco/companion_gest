"use client";

import React, { useMemo, useState } from "react";
import { Check, Copy, FolderOpen } from "lucide-react";

const UNC_REGEX = /\\\\[a-zA-Z0-9._-]+\\[^\r\n"'<>|]+/g;

export function extractUncPaths(text: string | undefined | null): string[] {
  if (!text) return [];
  const matches = text.match(UNC_REGEX) ?? [];
  const cleaned = matches
    .map((m) => m.replace(/[.,;)]+$/, "").trim())
    .filter((m) => m.length > 4);
  return Array.from(new Set(cleaned));
}

interface UncPathChipsProps {
  text: string | undefined | null;
  className?: string;
}

/**
 * Detecta rutas de red Windows (`\\Servidor\carpeta\...`) en cualquier texto
 * y muestra chips limpios con botón "Copiar ruta" en 1 clic (inmunes al tachado).
 */
export function UncPathChips({ text, className = "" }: UncPathChipsProps) {
  const paths = useMemo(() => extractUncPaths(text), [text]);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  if (paths.length === 0) return null;

  const handleCopy = async (path: string) => {
    try {
      await navigator.clipboard.writeText(path);
      setCopiedPath(path);
      window.setTimeout(() => setCopiedPath((cur) => (cur === path ? null : cur)), 2000);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className={`flex flex-wrap gap-1.5 not-italic no-underline ${className}`}>
      {paths.map((p) => {
        const isCopied = copiedPath === p;
        return (
          <button
            key={p}
            type="button"
            onClick={() => void handleCopy(p)}
            title={`Copiar ruta: ${p}`}
            className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
          >
            <FolderOpen className="size-3 shrink-0 text-[var(--ui-accent-ink)]" />
            <span className="max-w-[240px] truncate font-mono font-semibold">{p}</span>
            {isCopied ? (
              <Check className="size-3 shrink-0 text-emerald-600" />
            ) : (
              <Copy className="size-3 shrink-0 opacity-65" />
            )}
          </button>
        );
      })}
    </div>
  );
}
