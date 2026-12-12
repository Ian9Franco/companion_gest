"use client";

import React from "react";
import { TeamMember } from "@/lib/types";
import { ProfileAvatar } from "./ProfileIcon";

interface AvatarStackProps {
  members: TeamMember[];
  max?: number;
  size?: "xs" | "sm" | "md";
}

/**
 * Stack de avatares con icono único y color de cada integrante del equipo.
 */
export function AvatarStack({ members, max = 3, size = "sm" }: AvatarStackProps) {
  const visible = members.slice(0, max);
  const extra = members.length - visible.length;
  const extraDim =
    size === "xs"
      ? "w-6 h-6 text-[9px]"
      : size === "sm"
      ? "w-7 h-7 text-[10px]"
      : "w-9 h-9 text-xs";

  return (
    <div className="flex items-center -space-x-2">
      {visible.map((m) => (
        <ProfileAvatar
          key={m.id}
          icon={m.icon}
          color={m.color}
          avatarUrl={m.avatarUrl}
          name={`${m.name} (${m.role})`}
          size={size}
        />
      ))}
      {extra > 0 && (
        <div
          className={`${extraDim} rounded-full border-2 border-white bg-[#141413] text-white flex items-center justify-center font-bold tabular-nums shrink-0`}
        >
          +{extra}
        </div>
      )}
    </div>
  );
}
