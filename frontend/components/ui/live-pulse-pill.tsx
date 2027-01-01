"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, Video, X } from "lucide-react";
import { ProfileAvatar, type ProfileIconId } from "@/components/ui/ProfileIcon";
import { MOTION_SPRINGS } from "@/lib/motion/presets";

export type LivePulseStatus = "online" | "meeting" | "focus" | "offline";

export interface LivePulseParticipant {
  id: string;
  name: string;
  avatarUrl?: string;
  icon?: ProfileIconId;
  color?: string;
  role?: string;
  status?: LivePulseStatus;
  /** Destaca al participante con onda activa (ej. en llamada o hablando). */
  isActive?: boolean;
}

export interface LivePulsePillProps {
  participants: LivePulseParticipant[];
  /** `pulse` emana ondas suaves con el color de acento; `solid` es más sobrio. */
  variant?: "pulse" | "solid";
  title?: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  onSelectParticipant?: (participant: LivePulseParticipant) => void;
  maxPreview?: number;
  className?: string;
}

const STATUS_DOT_COLOR: Record<LivePulseStatus, string> = {
  online: "#22C55E",
  meeting: "var(--ui-accent, #f59e0b)",
  focus: "#F59E0B",
  offline: "#9A968E",
};

const STATUS_LABEL: Record<LivePulseStatus, string> = {
  online: "En línea",
  meeting: "En llamada",
  focus: "En foco",
  offline: "Desconectado",
};

/** Ecualizador minimalista reutilizable (inspirado en Live Pulse Pill · 21st.dev). */
export function SoundWaveBars({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-flex size-4 shrink-0 items-center justify-center gap-[2px] ${className}`}
      aria-hidden="true"
    >
      <span className="live-wave-bar h-2 w-[2px] rounded-full bg-current" style={{ animationDelay: "0s" }} />
      <span className="live-wave-bar h-3 w-[2px] rounded-full bg-current" style={{ animationDelay: "0.15s" }} />
      <span className="live-wave-bar h-2.5 w-[2px] rounded-full bg-current" style={{ animationDelay: "0.3s" }} />
      <span className="live-wave-bar h-2 w-[2px] rounded-full bg-current" style={{ animationDelay: "0.45s" }} />
    </span>
  );
}

/**
 * Píldora reutilizable de presencia en vivo del equipo, adaptada de Live Pulse Pill (@pranto39).
 * Usa tokens semánticos compatibles con todos los themes, flavors y Liquid Glass,
 * y respeta `prefers-reduced-motion`.
 */
export function LivePulsePill({
  participants,
  variant = "pulse",
  title = "Equipo en vivo",
  subtitle,
  actionLabel,
  onAction,
  onSelectParticipant,
  maxPreview = 4,
  className = "",
}: LivePulsePillProps) {
  const reducedMotion = useReducedMotion();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const sorted = useMemo(() => {
    const rank: Record<LivePulseStatus, number> = {
      meeting: 0,
      online: 1,
      focus: 2,
      offline: 3,
    };
    return [...participants].sort((a, b) => {
      const ra = rank[a.status ?? "offline"];
      const rb = rank[b.status ?? "offline"];
      if (ra !== rb) return ra - rb;
      return a.name.localeCompare(b.name, "es");
    });
  }, [participants]);

  const activeCount = useMemo(
    () => sorted.filter((p) => p.status && p.status !== "offline").length,
    [sorted],
  );
  const preview = sorted.slice(0, maxPreview);
  const remaining = Math.max(0, sorted.length - preview.length);
  const hasLivePulse = variant === "pulse" && activeCount > 0 && !reducedMotion;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (participants.length === 0) return null;

  return (
    <>
      <div className={`relative inline-flex shrink-0 items-center ${className}`}>
        {hasLivePulse ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full"
          >
            <span className="live-pill-ripple absolute inset-0 rounded-full" />
            <span
              className="live-pill-ripple absolute inset-0 rounded-full"
              style={{ animationDelay: "1.3s" }}
            />
          </span>
        ) : null}

        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-haspopup="dialog"
          className="glass-dropdown-surface relative z-10 inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[var(--text-primary)] shadow-xs transition-[transform,box-shadow,border-color] duration-200 hover:scale-[1.03] hover:border-[var(--border-strong)] active:scale-[0.98]"
        >
          <span
            className={`grid size-7 shrink-0 place-items-center rounded-full ${
              activeCount > 0
                ? "bg-[var(--ui-accent)] text-white"
                : "bg-[var(--bg-canvas)] text-[var(--text-muted)]"
            }`}
          >
            <SoundWaveBars className={activeCount > 0 ? "" : "opacity-50"} />
          </span>

          <span className="flex items-center -space-x-2">
            {preview.map((person) => (
              <span
                key={person.id}
                className="relative rounded-full ring-2 ring-[var(--bg-surface)]"
                title={`${person.name} · ${STATUS_LABEL[person.status ?? "offline"]}`}
              >
                <ProfileAvatar
                  name={person.name}
                  avatarUrl={person.avatarUrl}
                  icon={person.icon ?? "rocket"}
                  color={person.color ?? "#3B82F6"}
                  size="xs"
                />
                <span
                  aria-hidden="true"
                  className="absolute -bottom-0.5 -right-0.5 size-2 rounded-full ring-1 ring-[var(--bg-surface)]"
                  style={{
                    backgroundColor: STATUS_DOT_COLOR[person.status ?? "offline"],
                  }}
                />
              </span>
            ))}
          </span>

          <span className="inline-flex items-center gap-1 pr-1 text-[11px] font-bold tabular-nums text-[var(--text-primary)]">
            {activeCount > 0 ? (
              <span className="hidden sm:inline">{activeCount} act.</span>
            ) : remaining > 0 ? (
              <span>+{remaining}</span>
            ) : (
              <span>{sorted.length}</span>
            )}
            <ChevronDown className="size-3.5 opacity-65" />
          </span>
        </button>
      </div>

      {typeof document !== "undefined"
        ? createPortal(
            <AnimatePresence>
              {open ? (
                <motion.div
                  key="live-pulse-modal-backdrop"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  onClick={() => setOpen(false)}
                  className="fixed inset-0 z-[130] flex items-center justify-center bg-black/32 p-4 backdrop-blur-[3px]"
                >
                  <motion.div
                    role="dialog"
                    aria-modal="true"
                    aria-label={title}
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 10 }}
                    animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 6 }}
                    transition={MOTION_SPRINGS.snappy}
                    onClick={(e) => e.stopPropagation()}
                    className="glass-dropdown-surface flex max-h-[82dvh] w-full max-w-sm flex-col overflow-hidden rounded-[26px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xl"
                  >
                    <header className="flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-4">
                      <div>
                        <h3 className="font-editorial text-lg font-bold leading-tight">
                          {title}
                        </h3>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {subtitle ??
                            `${activeCount} activo${activeCount === 1 ? "" : "s"} · ${sorted.length} en el equipo`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOpen(false)}
                        aria-label="Cerrar"
                        className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <X className="size-4" />
                      </button>
                    </header>

                    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
                      <div className="grid grid-cols-3 gap-x-2 gap-y-4">
                        {sorted.map((person) => {
                          const status = person.status ?? "offline";
                          const isSpeaking = person.isActive || status === "meeting";
                          return (
                            <button
                              key={person.id}
                              type="button"
                              onClick={() => {
                                onSelectParticipant?.(person);
                                setOpen(false);
                              }}
                              className="group flex cursor-pointer flex-col items-center rounded-2xl p-1.5 text-center transition-colors hover:bg-[var(--bg-canvas)]/70"
                            >
                              <span className="relative inline-grid size-12 place-items-center rounded-full">
                                {isSpeaking && !reducedMotion ? (
                                  <span
                                    aria-hidden="true"
                                    className="live-pill-ripple absolute inset-0 rounded-full"
                                  />
                                ) : null}
                                <ProfileAvatar
                                  name={person.name}
                                  avatarUrl={person.avatarUrl}
                                  icon={person.icon ?? "rocket"}
                                  color={person.color ?? "#3B82F6"}
                                  size="md"
                                />
                                <span
                                  aria-hidden="true"
                                  className="absolute bottom-0 right-0 size-3 rounded-full ring-2 ring-[var(--bg-surface)]"
                                  style={{ backgroundColor: STATUS_DOT_COLOR[status] }}
                                />
                              </span>
                              <span className="mt-1.5 w-full truncate text-[11.5px] font-bold text-[var(--text-primary)]">
                                {person.name}
                              </span>
                              <span className="w-full truncate text-[9.5px] font-semibold text-[var(--text-muted)]">
                                {STATUS_LABEL[status]}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {actionLabel && onAction ? (
                      <footer className="border-t border-[var(--border-subtle)] px-5 py-3.5">
                        <button
                          type="button"
                          onClick={() => {
                            setOpen(false);
                            onAction();
                          }}
                          className="ui-action inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-full text-xs font-bold shadow-xs transition-transform active:scale-[0.98]"
                        >
                          <Video className="size-3.5" />
                          <span>{actionLabel}</span>
                        </button>
                      </footer>
                    ) : null}
                  </motion.div>
                </motion.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </>
  );
}
