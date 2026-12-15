"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CalendarClock, Check, CircleOff, PartyPopper, Snowflake, Sparkles } from "lucide-react";
import { setSeasonPreference, useSeasonPreference, type SeasonPreference } from "@/lib/seasonalEvents";

const options = [
  { id: "auto", label: "Automático", note: "Según la fecha local", Icon: CalendarClock },
  { id: "doomsday-christmas", label: "Navidad + Doomsday", note: "Nieve y gravedad invertida", Icon: Snowflake },
  { id: "new-year", label: "Año Nuevo", note: "Confeti y fuegos artificiales", Icon: PartyPopper },
  { id: "off", label: "Desactivado", note: "Sin efectos de temporada", Icon: CircleOff },
] as const;

export function SeasonPicker() {
  const preference = useSeasonPreference();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = options.find((option) => option.id === preference) ?? options[0];
  const Icon = preference === "auto" ? Sparkles : selected.Icon;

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
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div
      ref={container}
      className="relative shrink-0"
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
        aria-label={`Animaciones de temporada · ${selected.label}`}
        title={`Animaciones de temporada · ${selected.label}`}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((visible) => !visible)}
        className="ui-field flex min-h-10 min-w-10 cursor-pointer items-center justify-center gap-2 rounded-xl px-2.5 text-xs font-semibold hover:border-[var(--ui-accent-ink)]"
      >
        <Icon className="size-4 text-[var(--ui-accent-ink)]" aria-hidden="true" />
        <span className="hidden 2xl:inline">Animaciones</span>
      </button>
      {open && (
        <div
          id={panelId}
          role="group"
          aria-label="Animaciones de temporada"
          className="ui-panel absolute left-0 top-full z-50 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-2xl p-1.5 shadow-[var(--shadow-float)]"
        >
          <p className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Animaciones de temporada
          </p>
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
