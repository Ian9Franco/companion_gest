"use client";

import React from "react";
import { motion } from "framer-motion";
import { Bot, ShieldCheck, Sparkles, PlugZap, Layers } from "lucide-react";

interface CentroIaOverviewStripProps {
  flavorName: string;
  activeTokensCount: number;
  activeTab: "tokens" | "channel" | "skills";
  onSelectTab: (tab: "tokens" | "channel" | "skills") => void;
  toolsCount?: number;
  skillsCount?: number;
}

const TILE_DEFS = [
  {
    id: "tokens" as const,
    label: "Tokens MCP",
    sub: "Claves personales",
    icon: PlugZap,
  },
  {
    id: "channel" as const,
    label: "Canal Agentes",
    sub: "Handoffs y estado",
    icon: Bot,
  },
  {
    id: "skills" as const,
    label: "Skills",
    sub: "Propias y equipo",
    icon: Sparkles,
  },
];

/**
 * Grilla de metadatos + tarjetas de acceso inspirada en ProjectDetailView (Attio / Cursor / Brex),
 * conservando Nimbus Liquid Glass y bordes metálicos animados `.ai-metal-border`.
 */
export function CentroIaOverviewStrip({
  flavorName,
  activeTokensCount,
  activeTab,
  onSelectTab,
  toolsCount = 30,
  skillsCount = 14,
}: CentroIaOverviewStripProps) {
  const isLive = activeTokensCount > 0;

  return (
    <div className="space-y-4">
      {/* Meta Info Grid */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
        className="centro-ia-card grid grid-cols-2 gap-3.5 rounded-2xl p-3.5 sm:grid-cols-4 text-[11px]"
      >
        <div className="space-y-1">
          <p className="font-semibold text-[var(--text-muted)]">Estado</p>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
              isLive
                ? "border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                : "border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300"
            }`}
          >
            <span
              className={`size-1.5 rounded-full ${
                isLive ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
              }`}
            />
            {isLive ? "Conectado" : "Sin tokens"}
          </span>
        </div>

        <div className="space-y-1">
          <p className="font-semibold text-[var(--text-muted)]">Agencia</p>
          <p className="truncate font-bold text-[var(--text-primary)]">{flavorName}</p>
        </div>

        <div className="space-y-1">
          <p className="flex items-center gap-1 font-semibold text-[var(--text-muted)]">
            <Layers className="size-3" /> Capacidad
          </p>
          <p className="font-mono font-bold text-[var(--text-primary)]">
            {toolsCount} tools · {skillsCount} skills
          </p>
        </div>

        <div className="space-y-1">
          <p className="flex items-center gap-1 font-semibold text-[var(--text-muted)]">
            <ShieldCheck className="size-3" /> Seguridad
          </p>
          <p className="font-bold text-[var(--text-primary)]">SHA-256 · RLS</p>
        </div>
      </motion.div>

      {/* Attachment-style Quick Switcher Tiles */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {TILE_DEFS.map((tile) => {
          const Icon = tile.icon;
          const active = activeTab === tile.id;
          return (
            <button
              key={tile.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectTab(tile.id)}
              className={`flex cursor-pointer items-center gap-3 rounded-2xl p-3 text-left transition-transform active:scale-[0.99] ${
                active ? "ai-metal-border centro-ia-card" : "centro-ia-card opacity-85 hover:opacity-100"
              }`}
            >
              <div className="ui-modal-icon-badge relative z-10 flex size-9 shrink-0 items-center justify-center rounded-xl">
                <Icon className="size-4" />
              </div>
              <div className="relative z-10 min-w-0">
                <p className="truncate text-xs font-extrabold text-[var(--text-primary)]">
                  {tile.label}
                </p>
                <p className="truncate text-[10.5px] text-[var(--text-secondary)]">
                  {tile.id === "tokens"
                    ? `${activeTokensCount} activo${activeTokensCount === 1 ? "" : "s"}`
                    : tile.sub}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
