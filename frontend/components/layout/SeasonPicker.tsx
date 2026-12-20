"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  Pause,
  Play,
  CalendarClock,
  Check,
  CircleOff,
  CloudRain,
  Flower2,
  Leaf,
  PartyPopper,
  Snowflake,
  Sun,
} from "lucide-react";
import { useBuenosAiresWeather } from "@/lib/seasonal";
import { getDebugRainLevel, setDebugRainLevel, type DebugRainLevel } from "@/lib/seasonal/useBuenosAiresWeather";
import { setSeasonPreference, useSeasonalEvent, useSeasonPreference, type SeasonPreference } from "@/lib/seasonalEvents";

const options = [
  { id: "auto", label: "Automático", note: "Estación actual de Argentina", Icon: CalendarClock },
  { id: "summer", label: "Verano", note: "Rayos de sol, olas y arena", Icon: Sun },
  { id: "autumn", label: "Otoño", note: "Hojas en caída suave", Icon: Leaf },
  { id: "winter", label: "Invierno", note: "Nieve y cristales", Icon: Snowflake },
  { id: "spring", label: "Primavera", note: "Pétalos de jacarandá", Icon: Flower2 },
  { id: "doomsday-christmas", label: "Navidad + Doomsday", note: "Nieve y gravedad invertida", Icon: Snowflake },
  { id: "new-year", label: "Año Nuevo", note: "Confeti y fuegos artificiales", Icon: PartyPopper },
  { id: "off", label: "Desactivado", note: "Sin efectos de temporada", Icon: CircleOff },
] as const;

export function SeasonPicker({ paused, onPause, sidebar = false }: { sidebar?: boolean; paused: boolean; onPause: (value: boolean) => void }) {
  const season = useSeasonalEvent();
  const preference = useSeasonPreference();
  const weather = useBuenosAiresWeather();
  const [debugRain, setDebugRain] = useState<DebugRainLevel>(() => getDebugRainLevel());
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = options.find((option) => option.id === preference) ?? options[0];
  const active = options.find(option=>option.id===season);
  const Icon = active?.Icon ?? selected.Icon;
  const description = preference === "auto" && active ? selected.label + " · " + active.label : selected.label;
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!sidebar || !open) return;
    const el = panel.current;
    if (!el) return;
    const position = () => {
      const anchor = trigger.current?.getBoundingClientRect();
      if (!anchor || !anchor.width) { setOpen(false); return; }
      el.style.left = Math.max(12, anchor.right - 256) + "px";
      el.style.bottom = Math.max(12, window.innerHeight - anchor.top + 8) + "px";
      el.style.maxHeight = Math.max(80, anchor.top - 24) + "px";
    };
    position();
    el.showPopover?.();
    window.addEventListener("resize",position);
    window.addEventListener("scroll",position,true);
    return () => {
      window.removeEventListener("resize",position);
      window.removeEventListener("scroll",position,true);
    };
  },[open,sidebar]);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  function choose(id: SeasonPreference) {
    setSeasonPreference(id);
    onPause(false);
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div
      ref={container}
      className={sidebar ? "shrink-0" : "shrink-0 lg:hidden"}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-label={`Animaciones de temporada · ${description}`}
        title={`Animaciones de temporada · ${description}`}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((visible) => !visible)}
        className={`grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl border transition-colors lg:size-8 lg:rounded-full lg:border-transparent ${sidebar?"text-[var(--text-sidebar)] hover:bg-[var(--bg-sidebar-hover)] border-transparent":"text-[var(--ui-accent-ink)] bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:border-[var(--border-strong)] lg:bg-transparent lg:hover:bg-[var(--ui-hover)]"}`}
      >
        {paused && season ? <Play className="size-4" /> : <Icon className="size-4" aria-hidden="true" />}
      </button>
      {open && (
        <div
          ref={panel}
          popover={sidebar ? "manual" : undefined}
          id={panelId}
          role="group"
          aria-label="Animaciones de temporada"
          className={`ui-panel text-[var(--text-primary)] max-h-[65dvh] overflow-y-auto z-50 w-64 max-w-[calc(100vw-2rem)] rounded-2xl p-1.5 shadow-[var(--shadow-float)] ${sidebar?"fixed inset-auto m-0":"absolute right-0 top-full mt-2"}`}
        >
          <p className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Animaciones de temporada
          </p>
          {weather.raining && (
            <div className="mx-1.5 mb-1 flex items-center gap-2 rounded-xl border border-sky-500/25 bg-sky-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
              <CloudRain className="size-3.5 shrink-0" aria-hidden="true" />
              <span>
                Lluvia activa en Buenos Aires
                {weather.tempC != null ? ` · ${weather.tempC}°C` : ""}
              </span>
            </div>
          )}
          <div className="mx-1.5 mb-1.5 rounded-xl border border-dashed border-[var(--border-subtle)] p-2 space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Clima en sidebar
            </p>
            <div className="grid grid-cols-5 gap-1">
              {(
                [
                  [null, "Real"],
                  ["cloudy", "Nubl."],
                  [1, "Llov."],
                  [2, "Lluvia"],
                  [3, "Torm."],
                ] as const
              ).map(([lvl, label]) => (
                <button
                  key={String(lvl)}
                  type="button"
                  onClick={() => {
                    setDebugRainLevel(lvl);
                    setDebugRain(lvl);
                  }}
                  className={`rounded-lg px-1 py-1 text-[9.5px] font-bold cursor-pointer border transition-colors ${
                    debugRain === lvl
                      ? "bg-[var(--text-primary)] text-[var(--bg-canvas)] border-transparent"
                      : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--ui-hover)]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {season && (
            <button type="button" onClick={() => { onPause(!paused); setOpen(false); trigger.current?.focus(); }}
              className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-xs font-bold hover:bg-[var(--ui-hover)]">
              {paused ? <Play className="size-4" /> : <Pause className="size-4" />}
              {paused ? "Reanudar efectos" : "Pausar efectos"}
            </button>
          )}
          {options.map(({ id, label, note, Icon: OptionIcon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={preference === id}
              onClick={() => choose(id)}
              className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left ${preference === id ? "ui-accent-soft" : "hover:bg-[var(--ui-hover)]"}`}
            >
              <OptionIcon className="size-4 shrink-0" aria-hidden="true" />
              <span className="flex-1">
                <span className="block text-[13px] font-bold">{label}</span>
                <span className="block text-[11px] text-[var(--text-secondary)]">{note}</span>
              </span>
              {preference === id && <Check className="size-4" aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
