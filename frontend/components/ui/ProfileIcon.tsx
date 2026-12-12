"use client";

import React from "react";
import { Compass, Flame, Sparkles, Zap } from "lucide-react";

export type ProfileIconId = "sparkles" | "compass" | "flame" | "zap";

export const PROFILE_ICONS: {
  id: ProfileIconId;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "sparkles", label: "Estrella", Icon: Sparkles },
  { id: "compass", label: "Brújula", Icon: Compass },
  { id: "flame", label: "Llama", Icon: Flame },
  { id: "zap", label: "Rayo", Icon: Zap },
];

export const PROFILE_COLORS = [
  "#F6C8E4", // Rosa editorial
  "#FCE694", // Ámbar manteca
  "#B3C48A", // Salvia
  "#C3D7F7", // Lavanda cielo
  "#FAD4C0", // Melocotón
  "#E5DEFF", // Violeta suave
];

interface ProfileAvatarProps {
  icon: ProfileIconId;
  color: string;
  name?: string;
  size?: "xs" | "sm" | "md" | "lg";
}

const SIZE_MAP = {
  xs: { box: "w-6 h-6", icon: "w-3 h-3" },
  sm: { box: "w-7 h-7", icon: "w-3.5 h-3.5" },
  md: { box: "w-9 h-9", icon: "w-4 h-4" },
  lg: { box: "w-12 h-12", icon: "w-5 h-5" },
};

/**
 * Avatar de usuario basado en su icono único elegido (4 disponibles) y color personal.
 */
export function ProfileAvatar({
  icon,
  color,
  name,
  size = "sm",
}: ProfileAvatarProps) {
  const entry = PROFILE_ICONS.find((i) => i.id === icon) ?? PROFILE_ICONS[0];
  const Icon = entry.Icon;
  const dims = SIZE_MAP[size];

  return (
    <span
      title={name}
      className={`${dims.box} rounded-full border-2 border-white flex items-center justify-center text-[#141413] shadow-xs shrink-0`}
      style={{ backgroundColor: color }}
    >
      <Icon className={`${dims.icon} stroke-[2.2]`} />
    </span>
  );
}
