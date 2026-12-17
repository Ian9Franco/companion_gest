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
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
          active
            ? "bg-[#141413] text-[#FCE694] border-[#141413]"
            : "bg-white/85 text-[#141413] border-black/10 hover:bg-white"
        } ${className}`}
      >
        {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Icon className="size-3.5" />}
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
      className={`inline-flex items-center justify-center size-7 rounded-lg border shrink-0 cursor-pointer transition-colors ${
        active
          ? "bg-[#141413] text-[#FCE694] border-[#141413]"
          : "bg-[var(--bg-canvas)] text-[#5C5A55] border-[#E6E2D8] hover:border-[#141413] hover:text-[#141413]"
      } ${className}`}
    >
      {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Icon className="size-3.5" />}
    </button>
  );
}