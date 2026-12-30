"use client";

import * as React from "react";
import { MetalFx, type MetalFxPreset } from "metal-fx";
import { ArrowUp, Square } from "lucide-react";
import {
  useSurfaceTheme,
  type SurfaceTheme,
} from "@/components/ui/metal-prompt-bar-utils/use-surface-theme";

export interface MetalPromptBarChip {
  id: string;
  label: string;
  active?: boolean;
  icon?: React.ReactNode;
}

export interface MetalPromptBarProps {
  placeholder?: string;
  chips?: MetalPromptBarChip[];
  preset?: MetalFxPreset;
  theme?: SurfaceTheme;
  busy?: boolean;
  onSubmit?: (text: string) => void;
  onStop?: () => void;
  onChipClick?: (chipId: string) => void;
  maxRows?: number;
  className?: string;
}

/**
 * Composer con botón de envío rodeado de un anillo líquido `metal-fx`
 * que refleja luz sobre los chips en modo oscuro. Adaptado a tokens semánticos
 * de Companion Gest (Mañana / Tarde / Noche / Flavors / Liquid Glass).
 */
export function MetalPromptBar({
  placeholder = "Hacé una pregunta de seguimiento…",
  chips = [],
  preset = "chromatic",
  theme = "auto",
  busy = false,
  onSubmit,
  onStop,
  onChipClick,
  maxRows = 5,
  className = "",
}: MetalPromptBarProps) {
  const resolved = useSurfaceTheme(theme);
  const [text, setText] = React.useState("");
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);

  const chipKeys = chips.map((c) => c.id).join("|");
  const chipRefs = React.useMemo(
    () => (chipKeys ? chipKeys.split("|").map(() => React.createRef<HTMLButtonElement>()) : []),
    [chipKeys],
  );

  const canSend = text.trim().length > 0 && !busy;

  const resize = (el: HTMLTextAreaElement) => {
    el.style.height = "0px";
    const line = parseFloat(getComputedStyle(el).lineHeight) || 22;
    el.style.height = `${Math.min(el.scrollHeight, line * maxRows)}px`;
  };

  const submit = () => {
    if (!canSend) return;
    onSubmit?.(text.trim());
    setText("");
    const el = textareaRef.current;
    if (el) {
      el.value = "";
      resize(el);
    }
  };

  return (
    <div
      className={`w-full rounded-[22px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-[0_8px_28px_-14px_rgba(0,0,0,0.28)] ${className}`}
    >
      <textarea
        ref={textareaRef}
        rows={1}
        value={text}
        placeholder={placeholder}
        aria-label="Seguimiento para la IA"
        onChange={(event) => {
          setText(event.target.value);
          resize(event.target);
        }}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing
          ) {
            event.preventDefault();
            submit();
          }
        }}
        className="block w-full resize-none bg-transparent px-1 pt-0.5 text-[13.5px] leading-6 text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
      />
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {chips.map((chip, index) => (
          <button
            key={chip.id}
            ref={chipRefs[index]}
            type="button"
            onClick={() => onChipClick?.(chip.id)}
            className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-[11px] font-bold transition-colors ${
              chip.active
                ? "border-[var(--ui-accent)]/60 bg-[var(--ui-accent-soft)]/55 text-[var(--ui-accent-ink)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            {chip.icon}
            <span>{chip.label}</span>
          </button>
        ))}

        <span className="ms-auto hidden text-[10.5px] text-[var(--text-muted)] sm:block">
          {busy ? "Generando en vivo…" : "Enter para enviar"}
        </span>

        <MetalFx
          variant="circle"
          preset={preset}
          theme={resolved}
          reflectionTargets={chipRefs}
          className={`inline-flex shrink-0 ${!canSend && !busy ? "opacity-65" : ""}`}
        >
          <button
            type="button"
            aria-label={busy ? "Detener generación" : "Enviar"}
            disabled={!canSend && !busy}
            onClick={busy ? onStop : submit}
            className="flex size-9 cursor-pointer items-center justify-center rounded-full text-[var(--text-primary)] transition-transform active:scale-95 disabled:cursor-not-allowed"
          >
            {busy ? (
              <Square className="size-3.5 fill-current" />
            ) : (
              <ArrowUp className="size-4" />
            )}
          </button>
        </MetalFx>
      </div>
    </div>
  );
}

export default MetalPromptBar;
