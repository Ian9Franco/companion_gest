"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { TeamMember } from "@/lib/types";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";

const PRESENCE_RING: Record<string, string> = {
  online: "bg-[#22C55E]",
  meeting: "bg-[var(--ui-accent-ink)]",
  focus: "bg-[#F59E0B]",
};

const TOOLTIP_GAP_PX = 6;
const VIEWPORT_PAD_PX = 8;

type FacepileTooltipState = {
  memberId: string;
  name: string;
  count: number;
  rect: DOMRect;
};

function computeTooltipPosition(rect: DOMRect, width: number, height: number) {
  const placeAbove = rect.top >= height + TOOLTIP_GAP_PX + VIEWPORT_PAD_PX;
  const top = placeAbove
    ? rect.top - TOOLTIP_GAP_PX - height
    : rect.bottom + TOOLTIP_GAP_PX;
  const centerX = rect.left + rect.width / 2;
  const left = Math.max(
    VIEWPORT_PAD_PX + width / 2,
    Math.min(window.innerWidth - VIEWPORT_PAD_PX - width / 2, centerX),
  );
  return { top, left };
}

function FacepileMemberTooltip({ tooltip }: { tooltip: FacepileTooltipState }) {
  const tipRef = useRef<HTMLSpanElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    const el = tipRef.current;
    if (!el) return;
    setPosition(computeTooltipPosition(tooltip.rect, el.offsetWidth, el.offsetHeight));
  }, [tooltip]);

  return (
    <span
      ref={tipRef}
      role="tooltip"
      style={
        position
          ? { top: position.top, left: position.left, transform: "translateX(-50%)" }
          : { top: -9999, left: -9999, visibility: "hidden" as const }
      }
      className="pointer-events-none fixed z-[9999] whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] shadow-[var(--shadow-float,0_4px_12px_rgba(20,20,19,0.12))]"
    >
      <span>{tooltip.name}</span>
      <span className="mx-1.5 font-normal text-[var(--text-muted)]">·</span>
      <span className="tabular-nums font-normal text-[var(--text-secondary)]">
        {tooltip.count} activa{tooltip.count === 1 ? "" : "s"}
      </span>
    </span>
  );
}

interface TeamMemberFacepileProps {
  members: TeamMember[];
  taskCountByMemberId: Record<string, number>;
  activeMemberId: string | "all";
  onToggleMember: (memberId: string) => void;
}

/**
 * Facepile compacto del equipo en dashboard: avatares solapados con contador
 * de tareas activas, indicador de presencia en vivo y tooltip al hover.
 */
export function TeamMemberFacepile({
  members,
  taskCountByMemberId,
  activeMemberId,
  onToggleMember,
}: TeamMemberFacepileProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [tooltip, setTooltip] = useState<FacepileTooltipState | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setMounted(true), 0);
    return () => window.clearTimeout(t);
  }, []);

  const hideTooltip = useCallback(() => {
    setTooltip(null);
  }, []);

  const showTooltipFor = useCallback(
    (member: TeamMember, target: HTMLElement) => {
      setTooltip({
        memberId: member.id,
        name: member.name,
        count: taskCountByMemberId[member.id] ?? 0,
        rect: target.getBoundingClientRect(),
      });
    },
    [taskCountByMemberId],
  );

  useEffect(() => {
    if (!tooltip) return;

    const onScrollOrResize = () => hideTooltip();

    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    const scroller = scrollContainerRef.current;
    scroller?.addEventListener("scroll", onScrollOrResize, { passive: true });

    return () => {
      window.removeEventListener("scroll", onScrollOrResize, true);
      window.removeEventListener("resize", onScrollOrResize);
      scroller?.removeEventListener("scroll", onScrollOrResize);
    };
  }, [tooltip, hideTooltip]);

  if (members.length === 0) return null;

  return (
    <div
      ref={scrollContainerRef}
      className="flex min-w-0 max-w-full items-center overflow-x-auto py-2 pl-1 pr-2 [scrollbar-width:none] [-webkit-overflow-scrolling:touch] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      role="group"
      aria-label="Filtrar por integrante"
    >
      <ul className="isolate flex flex-nowrap md:flex-wrap items-center gap-y-2 list-none m-0 px-0.5 py-1">
        {members.map((m) => {
          const count = taskCountByMemberId[m.id] ?? 0;
          const active = activeMemberId === m.id;
          const presenceClass = PRESENCE_RING[m.status];

          return (
            <li
              key={m.id}
              className={`relative -ml-1.5 first:ml-0 hover:z-30 focus-within:z-30 ${active ? "z-20" : ""}`}
            >
              <button
                type="button"
                onClick={() => onToggleMember(m.id)}
                onMouseEnter={(e) => showTooltipFor(m, e.currentTarget)}
                onMouseLeave={hideTooltip}
                onFocus={(e) => showTooltipFor(m, e.currentTarget)}
                onBlur={hideTooltip}
                aria-pressed={active}
                aria-label={`${m.name}, ${count} tarea${count === 1 ? "" : "s"} activa${count === 1 ? "" : "s"}${
                  presenceClass
                    ? m.status === "meeting"
                      ? ", en llamada"
                      : m.status === "focus"
                        ? ", en foco"
                        : ", en línea"
                    : ""
                }`}
                className={[
                  "group relative block rounded-full cursor-pointer motion-safe:transition-transform duration-200 ease-out",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#141413] focus-visible:ring-offset-2",
                  "motion-safe:hover:scale-110 motion-safe:focus-visible:scale-110",
                  active
                    ? "ring-2 ring-[#141413] ring-offset-2 ring-offset-[var(--bg-canvas,#FAF8F3)]"
                    : "motion-safe:hover:ring-2 motion-safe:hover:ring-[#141413]/35 motion-safe:hover:ring-offset-2 motion-safe:hover:ring-offset-[var(--bg-canvas,#FAF8F3)]",
                ].join(" ")}
              >
                <ProfileAvatar
                  icon={m.icon}
                  color={m.color}
                  avatarUrl={m.avatarUrl}
                  size="sm"
                />
                {presenceClass && (
                  <span
                    className={`absolute bottom-0 left-0 w-2.5 h-2.5 rounded-full border-2 border-white ${presenceClass}`}
                    aria-hidden
                  />
                )}
                {count > 0 && (
                  <span
                    className="absolute -top-1 left-1/2 -translate-x-1/2 min-w-[15px] h-[15px] px-0.5 rounded-full bg-[#141413] text-white text-[9px] font-bold leading-[15px] text-center tabular-nums shadow-sm z-[1]"
                    aria-hidden
                  >
                    {count > 99 ? "99+" : count}
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
      {mounted &&
        tooltip &&
        typeof document !== "undefined" &&
        createPortal(<FacepileMemberTooltip tooltip={tooltip} />, document.body)}
    </div>
  );
}