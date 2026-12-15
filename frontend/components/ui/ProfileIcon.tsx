"use client";

import React from "react";
import {
  Anchor,
  Camera,
  Cat,
  Clover,
  Code2,
  Coffee,
  Compass,
  Cpu,
  Crown,
  Dog,
  Feather,
  Flame,
  Gem,
  Globe,
  Heart,
  Leaf,
  Moon,
  Music,
  Palette,
  Rocket,
  Sparkles,
  Star,
  Sun,
  Zap,
} from "lucide-react";

export const PROFILE_ICONS = [
  { id: "sparkles", label: "Estrella", Icon: Sparkles },
  { id: "compass", label: "Brújula", Icon: Compass },
  { id: "flame", label: "Llama", Icon: Flame },
  { id: "zap", label: "Rayo", Icon: Zap },
  { id: "rocket", label: "Cohete", Icon: Rocket },
  { id: "star", label: "Astro", Icon: Star },
  { id: "heart", label: "Corazón", Icon: Heart },
  { id: "crown", label: "Corona", Icon: Crown },
  { id: "gem", label: "Gema", Icon: Gem },
  { id: "feather", label: "Pluma", Icon: Feather },
  { id: "sun", label: "Sol", Icon: Sun },
  { id: "moon", label: "Luna", Icon: Moon },
  { id: "leaf", label: "Hoja", Icon: Leaf },
  { id: "coffee", label: "Café", Icon: Coffee },
  { id: "music", label: "Música", Icon: Music },
  { id: "camera", label: "Cámara", Icon: Camera },
  { id: "palette", label: "Paleta", Icon: Palette },
  { id: "code", label: "Código", Icon: Code2 },
  { id: "cpu", label: "Chip", Icon: Cpu },
  { id: "globe", label: "Globo", Icon: Globe },
  { id: "anchor", label: "Ancla", Icon: Anchor },
  { id: "clover", label: "Trébol", Icon: Clover },
  { id: "cat", label: "Gato", Icon: Cat },
  { id: "dog", label: "Perro", Icon: Dog },
] as const;

export type ProfileIconId = (typeof PROFILE_ICONS)[number]["id"] | string;

/**
 * Elige un ícono aleatorio de la galería Lucide (priorizando los no usados,
 * pero sin bloquear nunca si se repiten).
 */
export function pickRandomProfileIcon(taken: string[] = []): ProfileIconId {
  const unused = PROFILE_ICONS.filter((i) => !taken.includes(i.id));
  const pool = unused.length > 0 ? unused : PROFILE_ICONS;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx]?.id ?? "sparkles";
}

export const PROFILE_COLORS = [
  "#D9A7A8", // Rosa empolvado Palo Alto
  "#EFE8D2", // Crema Palo Alto
  "#A09C3E", // Oliva Palo Alto
  "#C3D7F7", // Lavanda cielo
  "#FAD4C0", // Melocotón
  "#6B1F42", // Vino violáceo
];

interface ProfileAvatarProps {
  icon: ProfileIconId;
  color: string;
  avatarUrl?: string;
  name?: string;
  size?: "xs" | "sm" | "md" | "lg";
}

// El fondo del avatar lo elige cada persona y no cambia al invertir el tema.
function avatarInk(background: string) {
  if (!/^#[a-f0-9]{6}$/i.test(background)) return "#141413";
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(background.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? "#000000" : "#ffffff";
}

const SIZE_MAP = {
  xs: { box: "w-6 h-6", icon: "w-3 h-3" },
  sm: { box: "w-7 h-7", icon: "w-3.5 h-3.5" },
  md: { box: "w-9 h-9", icon: "w-4 h-4" },
  lg: { box: "w-12 h-12", icon: "w-5 h-5" },
};

/**
 * Avatar de usuario: muestra la foto personalizada comprimida si existe,
 * o su icono asignado de la galería Lucide y color personal.
 */
export function ProfileAvatar({
  icon,
  color,
  avatarUrl,
  name,
  size = "sm",
}: ProfileAvatarProps) {
  const entry = PROFILE_ICONS.find((i) => i.id === icon) ?? PROFILE_ICONS[0];
  const Icon = entry.Icon;
  const dims = SIZE_MAP[size];

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name ?? "Avatar"}
        title={name}
        className={`${dims.box} rounded-full border border-black/10 object-cover shadow-xs shrink-0`}
      />
    );
  }

  return (
    <span
      title={name}
      className={`${dims.box} rounded-full border border-black/10 flex items-center justify-center shadow-xs shrink-0`}
      style={{ backgroundColor: color, color: avatarInk(color) }}
    >
      <Icon className={`${dims.icon} stroke-[2.2]`} />
    </span>
  );
}
