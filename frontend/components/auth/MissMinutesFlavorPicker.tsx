"use client";

import React, { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, Loader2 } from "lucide-react";
import type { PendingFlavorSelection } from "@/lib/auth/flavorPicker";

interface MissMinutesFlavorPickerProps {
  selection: PendingFlavorSelection;
  onConfirm: (flavorId: string, rememberForToday: boolean) => Promise<{ ok: boolean; error?: string }>;
  onCancel?: () => void;
}

/**
 * Paso posterior al login (solo para usuarios con 2+ flavors).
 * Se renderiza DENTRO de la misma tarjeta de LoginGate, sin cambiar su fondo ni tipografía.
 * Presentado por Miss Minutes usando los assets de `/miss_minutes/` y el globo de diálogo de TVA.
 */
const LAST_LINE_KEY = "companion:miss-minutes-flavor-line:v1";

function buildMissMinutesLines(name: string): string[] {
  return [
    `“¡Hey, ${name}! Tic-tac… ¿a qué línea temporal te mando hoy?”`,
    `“¡Buenas, ${name}! El reloj no espera… ¿en qué agencia te anoto hoy?”`,
    `“¡Hola, cariño! Antes de abrir el portal, decime: ¿a dónde vas hoy, ${name}?”`,
    `“¡Ojo con el reloj, ${name}! Elegí tu línea temporal y te abro paso.”`,
    `“¡Qué puntualidad, ${name}! ¿Con qué espacio arrancás hoy?”`,
    `“Tic-tac, ${name}… decime tu destino y te cuido la línea temporal.”`,
  ];
}

function pickMissMinutesLine(name: string): string {
  const lines = buildMissMinutesLines(name);
  if (typeof window === "undefined") return lines[0]!;
  try {
    const prevRaw = sessionStorage.getItem(LAST_LINE_KEY);
    const prevIdx = prevRaw !== null ? Number(prevRaw) : -1;
    let idx = Math.floor(Math.random() * lines.length);
    if (lines.length > 1 && idx === prevIdx) {
      idx = (idx + 1) % lines.length;
    }
    sessionStorage.setItem(LAST_LINE_KEY, String(idx));
    return lines[idx]!;
  } catch {
    return lines[Math.floor(Math.random() * lines.length)]!;
  }
}

export function MissMinutesFlavorPicker({
  selection,
  onConfirm,
  onCancel,
}: MissMinutesFlavorPickerProps) {
  const prefersReduced = useReducedMotion();
  const [greeting] = useState(() => pickMissMinutesLine(selection.displayName));
  const [chosenId, setChosenId] = useState(selection.preselectedFlavorId);
  const [rememberToday, setRememberToday] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const chosenFlavor =
    selection.flavors.find((f) => f.id === chosenId) ?? selection.flavors[0] ?? null;

  const submit = async (flavorId: string) => {
    if (!flavorId || submitting) return;
    setError("");
    setSubmitting(true);
    const res = await onConfirm(flavorId, rememberToday);
    setSubmitting(false);
    if (!res.ok && res.error) {
      setError(res.error);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && chosenId && !submitting) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "BUTTON" && (e.target as HTMLButtonElement).type !== "submit") return;
        e.preventDefault();
        void submit(chosenId);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <motion.div
      initial={prefersReduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReduced ? { opacity: 1 } : { opacity: 0, y: -6 }}
      transition={{ duration: prefersReduced ? 0 : 0.24, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col items-center gap-3.5"
      role="region"
      aria-label="Seleccionar espacio de trabajo"
    >
      {/* Globo de diálogo estilo MissMinutesPreloader */}
      <div className="relative w-full max-w-[330px]">
        <div className="relative rounded-2xl border-2 border-[#d6cfc0] bg-white px-4 py-2.5 text-center shadow-sm">
          <p className="text-[12.5px] font-bold leading-snug text-[#151310]">
            {greeting}
          </p>
          <span
            aria-hidden
            className="absolute -bottom-[9px] left-1/2 size-4 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-[#d6cfc0] bg-white"
          />
        </div>
      </div>

      {/* Miss Minutes (asset existente en /miss_minutes/) */}
      <motion.img
        src="/miss_minutes/miss_minutes_accessapprove.webp"
        alt="Miss Minutes"
        initial={prefersReduced ? { opacity: 1 } : { opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: prefersReduced ? 0 : 0.26 }}
        className="h-[88px] w-auto select-none object-contain drop-shadow-[0_6px_16px_rgba(255,157,59,0.28)]"
      />

      {/* Opciones de flavors del usuario (logo + nombre) */}
      <div className="grid w-full grid-cols-1 gap-2" role="radiogroup" aria-label="Flavors disponibles">
        {selection.flavors.map((flavor) => {
          const active = flavor.id === chosenId;
          return (
            <button
              key={flavor.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={submitting}
              onClick={() => setChosenId(flavor.id)}
              onDoubleClick={() => void submit(flavor.id)}
              className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-all ${
                active
                  ? "border-[#151310] bg-white shadow-sm ring-2 ring-[#151310]/10"
                  : "border-[#e2dccf] bg-white/75 hover:border-[#b8afa0] hover:bg-white"
              } disabled:opacity-60`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="flex h-9 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#e2dccf] bg-white px-1.5 py-1"
                  style={active ? { borderColor: flavor.color } : undefined}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={flavor.logo}
                    alt={flavor.name}
                    className="h-full w-full object-contain"
                  />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-bold text-[#151310]">{flavor.name}</p>
                  {flavor.tagline && (
                    <p className="truncate text-[10.5px] text-[#6e675d]">{flavor.tagline}</p>
                  )}
                </div>
              </div>
              <span
                className={`grid size-5 shrink-0 place-items-center rounded-full border transition-colors ${
                  active
                    ? "border-[#151310] bg-[#151310] text-white"
                    : "border-[#c9c1b2] text-transparent"
                }`}
              >
                <Check className="size-3" />
              </span>
            </button>
          );
        })}
      </div>

      {/* Recordar por hoy */}
      <label className="flex w-full cursor-pointer items-center gap-2 px-1 text-[11.5px] font-medium text-[#4a4640]">
        <input
          type="checkbox"
          checked={rememberToday}
          onChange={(e) => setRememberToday(e.target.checked)}
          disabled={submitting}
          className="size-3.5 rounded border-[#b8afa0] accent-[#141413]"
        />
        <span>Recordar por hoy (hasta medianoche hora Argentina)</span>
      </label>

      {error && (
        <p role="alert" className="w-full text-center text-xs font-semibold text-rose-600">
          {error}
        </p>
      )}

      {/* Botón principal: "Entrar a <flavor>" */}
      <button
        type="button"
        disabled={submitting || !chosenFlavor}
        onClick={() => chosenFlavor && void submit(chosenFlavor.id)}
        className="inline-flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#141413] text-[14px] font-semibold text-white transition-all hover:opacity-92 active:scale-[0.99] disabled:opacity-55"
      >
        {submitting ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <ArrowRight className="h-4 w-4" />
        )}
        <span>
          {submitting
            ? "Ingresando…"
            : chosenFlavor
              ? `Entrar a ${chosenFlavor.name}`
              : "Ingresar"}
        </span>
      </button>

      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="cursor-pointer text-[11px] font-semibold text-[#6e675d] transition-colors hover:text-[#151310]"
        >
          Usar otra cuenta
        </button>
      )}
    </motion.div>
  );
}
