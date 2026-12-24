"use client";

import { Bell, BellRing, Loader2 } from "lucide-react";
import { useState } from "react";
import { useAppStore } from "@/lib/store";

type Variant = "card" | "header";

export function ClientPrioritizeToggle({
  clientId,
  variant = "card",
  className = "",
}: {
  clientId: string;
  variant?: Variant;
  className?: string;
}) {
  const { isClientPrioritized, toggleClientPriority } = useAppStore();
  const active = isClientPrioritized(clientId);
  const [busy, setBusy] = useState(false);

  const onClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    try {
      await toggleClientPriority(clientId);
    } finally {
      setBusy(false);
    }
  };

  const Icon = active ? BellRing : Bell;
  const label = active ? "Dejar de priorizar" : "Priorizar";

  if (variant === "header") {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        title={active ? `${label} — recibís avisos de este cliente` : `${label} cliente — avisos push`}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold cursor-pointer transition-colors shadow-sm ${
          active
            ? "bg-[var(--bg-sidebar-hover)] text-amber-300 border-white/25 ring-1 ring-white/15"
            : "bg-[var(--bg-sidebar-island)] text-[var(--text-sidebar)] border-white/15 hover:bg-[var(--bg-sidebar-hover)]"
        } ${className}`}
      >
        {busy ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : (
          <Icon className="size-3.5 shrink-0" strokeWidth={2.25} />
        )}
        Priorizar
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={active ? `${label} — recibís avisos` : `${label} — avisos del planificador y tareas`}
      className={`inline-flex items-center justify-center size-7 rounded-lg border shrink-0 cursor-pointer transition-colors shadow-sm ${
        active
          ? "bg-neutral-950 text-amber-300 border-neutral-950 shadow-md ring-1 ring-black/20"
          : "bg-white/95 text-neutral-950 border-black/20 hover:border-black/45 hover:bg-white ring-1 ring-black/8"
      } ${className}`}
    >
      {busy ? (
        <Loader2 className="size-3.5 animate-spin" />
      ) : (
        <Icon className="size-3.5 shrink-0" strokeWidth={2.25} />
      )}
    </button>
  );
}