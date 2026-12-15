"use client";

import React from "react";
import {
  BarChart3,
  BookOpen,
  Code2,
  Film,
  FolderKanban,
  Layers,
  MessageCircle,
  Video,
  Wrench,
} from "lucide-react";
import { ResourceItem } from "@/lib/types";

const KIND_META: Record<
  ResourceItem["kind"],
  {
    bg: string;
    fg: string;
    label: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  tool: { bg: "#FCE694", fg: "#78350F", label: "Herramienta", Icon: Wrench },
  doc: { bg: "#DBEAFE", fg: "#1D4ED8", label: "Documentación", Icon: BookOpen },
  forum: { bg: "#E5DEFF", fg: "#5B21B6", label: "Foro / Comunidad", Icon: MessageCircle },
  report: { bg: "#DCFCE7", fg: "#15803D", label: "Reporte", Icon: BarChart3 },
  video: { bg: "#FFE4E6", fg: "#BE123C", label: "Video / Multimedia", Icon: Film },
  figma: { bg: "var(--ui-accent-soft)", fg: "var(--ui-accent-ink)", label: "Figma", Icon: Layers },
  meet: { bg: "#DCFCE7", fg: "#15803D", label: "Meet", Icon: Video },
  drive: { bg: "#FEF3C7", fg: "#B45309", label: "Drive", Icon: FolderKanban },
  github: { bg: "#F3E8FF", fg: "#6D28D9", label: "GitHub", Icon: Code2 },
};

export function ResourceChip({
  kind,
  compact = false,
  title,
}: {
  kind: ResourceItem["kind"];
  compact?: boolean;
  title?: string;
}) {
  const meta = KIND_META[kind] ?? KIND_META.tool;
  const Icon = meta.Icon;

  if (compact) {
    return (
      <span
        title={title ?? meta.label}
        className="w-6 h-6 rounded-full inline-flex items-center justify-center border border-white/80 shadow-xs shrink-0"
        style={{ backgroundColor: meta.bg, color: meta.fg }}
      >
        <Icon className="w-3.5 h-3.5" />
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold"
      style={{ backgroundColor: meta.bg, color: meta.fg }}
    >
      <Icon className="w-3.5 h-3.5" />
      <span>{title ?? meta.label}</span>
    </span>
  );
}
