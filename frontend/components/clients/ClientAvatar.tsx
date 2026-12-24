"use client";

import React, { useState } from "react";

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function ClientAvatar({
  name,
  avatarUrl,
  accent,
  textColor = "#141413",
  size = "md",
  className = "",
}: {
  name: string;
  avatarUrl?: string | null;
  accent?: string;
  textColor?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const src = avatarUrl?.trim();
  const dims =
    size === "lg"
      ? "size-12 rounded-2xl text-sm"
      : size === "sm"
        ? "size-7 rounded-lg text-[10px]"
        : "size-9 rounded-xl text-xs";

  if (src && !failed) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={src}
        alt={name}
        onError={() => setFailed(true)}
        referrerPolicy="no-referrer"
        className={`${dims} shrink-0 object-cover border border-white/70 shadow-sm bg-white/80 ${className}`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${dims} shrink-0 inline-grid place-items-center font-extrabold border border-black/10 shadow-2xs select-none ${className}`}
      style={{
        backgroundColor: accent ? `color-mix(in srgb, ${accent} 22%, white)` : "rgba(255,255,255,0.85)",
        color: textColor,
      }}
    >
      {getInitials(name)}
    </span>
  );
}
