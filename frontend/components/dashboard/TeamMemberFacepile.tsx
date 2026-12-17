"use client";

import React from "react";
import { TeamMember } from "@/lib/types";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";

const PRESENCE_RING: Record<string, string> = {
  online: "bg-[#22C55E]",
  meeting: "bg-[var(--ui-accent-ink)]",
  focus: "bg-[#F59E0B]",
};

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
  if (members.length === 0) return null;

  return (
    <div
      className="flex min-w-0 max-w-full items-center overflow-x-auto overflow-y-visible py-2 pl-1 pr-2 [scrollbar-width:none] [-webkit-overflow-scrolling:touch] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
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
                <span
                  className="pointer-events-none absolute left-1/2 bottom-[calc(100%+6px)] -translate-x-1/2 whitespace-nowrap rounded-lg border border-[var(--border-subtle,#E6E2D8)] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#141413] shadow-md opacity-0 scale-95 transition-all duration-150 group-hover:opacity-100 group-hover:scale-100 group-focus-visible:opacity-100 group-focus-visible:scale-100 z-[60]"
                  role="tooltip"
                >
                  <span>{m.name}</span>
                  <span className="mx-1.5 text-[#9A968E] font-normal">·</span>
                  <span className="tabular-nums text-[#5C5A55]">
                    {count} activa{count === 1 ? "" : "s"}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}