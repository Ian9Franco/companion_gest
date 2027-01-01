"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowUpRight, GitCommitHorizontal, History, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { AppSection } from "@/lib/types";
import { ISLAND_OPEN_HISTORY_EVENT } from "@/lib/dynamicIsland/islandConstants";
import { EdgeLightCard } from "@/components/ui/EdgeLight";
import { FluidDrawer } from "@/components/ui/FluidDrawer";

function resolveSection(pathname: string): { id: AppSection; label: string } {
  if (pathname.startsWith("/planner")) return { id: "planner", label: "Planificador" };
  if (pathname.startsWith("/clients")) return { id: "clients", label: "Clientes" };
  if (pathname.startsWith("/tasks")) return { id: "tasks", label: "Tareas" };
  if (pathname.startsWith("/resources")) return { id: "resources", label: "Recursos" };
  if (pathname.startsWith("/team")) return { id: "team", label: "Equipo" };
  if (pathname.startsWith("/commissions")) return { id: "commissions", label: "Comisiones" };
  return { id: "general", label: "Dashboard" };
}

function getActionTone(action: string): "deleted" | "added" | "updated" {
  const normalized = action.toLowerCase();
  if (
    normalized.includes("elimin") ||
    normalized.includes("borr") ||
    normalized.includes("archiv") ||
    normalized.includes("descart") ||
    normalized.includes("quit")
  ) {
    return "deleted";
  }
  if (
    normalized.includes("cre") ||
    normalized.includes("agreg") ||
    normalized.includes("duplic") ||
    normalized.includes("subi") ||
    normalized.includes("registr") ||
    normalized.includes("uni") ||
    normalized.includes("reactiv") ||
    normalized.includes("complet")
  ) {
    return "added";
  }
  return "updated";
}

function formatAuditDetail(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("{")) return trimmed;
  try {
    const parsed = JSON.parse(trimmed) as {
      via?: unknown;
      agent?: unknown;
      tool?: unknown;
    };
    if (parsed.via === "mcp") {
      const parts = [
        parsed.agent ? `Vía MCP (${String(parsed.agent)})` : "Vía MCP",
        parsed.tool ? String(parsed.tool) : null,
      ].filter(Boolean);
      return parts.join(" · ");
    }
  } catch {
    /* dejar texto original si no es JSON válido */
  }
  return trimmed;
}

const TONE_STYLES = {
  deleted: {
    card: "bg-[#EF4444]/10 border-[#EF4444]/30",
    edge: "#EF4444",
    badge: "bg-[#EF4444]/15 text-[#EF4444]",
  },
  added: {
    card: "bg-[#22C55E]/10 border-[#22C55E]/30",
    edge: "#22C55E",
    badge: "bg-[#22C55E]/15 text-[#16A34A]",
  },
  updated: {
    card: "bg-[var(--bg-surface)] border-[var(--border-subtle)]",
    edge: "var(--accent-brand-alt, var(--accent-primary, #3B82F6))",
    badge:
      "bg-[color-mix(in_srgb,var(--accent-brand-alt,var(--accent-primary,#3B82F6))_15%,transparent)] text-[var(--accent-brand-alt,var(--accent-primary,#3B82F6))]",
  },
} as const;

/**
 * Panel lateral tipo historial Git filtrado POR SECCIÓN activa.
 * El overlay se porta a `document.body` para no quedar recortado por el
 * `transform` del topbar móvil (`.responsive-topbar`).
 */
function resolveEntryHref(
  section: AppSection,
  target: string,
  clients: { id: string; name: string }[],
): { href: string; label: string } {
  const normalizedTarget = target.trim().toLowerCase();
  if (section === "clients") {
    const matched = clients.find(
      (c) =>
        c.name.trim().toLowerCase() === normalizedTarget ||
        normalizedTarget.includes(c.name.trim().toLowerCase()),
    );
    if (matched) return { href: `/clients/${matched.id}`, label: "Ver ficha" };
    return { href: "/clients", label: "Ir a Clientes" };
  }
  if (section === "planner") return { href: "/planner", label: "Ver en Planificador" };
  if (section === "tasks") return { href: "/tasks", label: "Ver en Tareas" };
  if (section === "resources") return { href: "/resources", label: "Ver en Recursos" };
  if (section === "team") return { href: "/team", label: "Ver en Equipo" };
  if (section === "commissions") return { href: "/commissions", label: "Ver en Comisiones" };
  return { href: "/", label: "Ir al Dashboard" };
}

export function ActivityHistoryDrawer({
  triggerClassName = "",
}: {
  triggerClassName?: string;
} = {}) {
  const pathname = usePathname();
  const router = useRouter();
  const { auditLog, clients } = useAppStore();
  const [open, setOpen] = useState(false);

  const section = resolveSection(pathname);
  const sectionLogs = auditLog.filter((e) => e.section === section.id);

  useEffect(() => {
    const onOpenFromIsland = () => {
      setOpen(true);
    };
    window.addEventListener(ISLAND_OPEN_HISTORY_EVENT, onOpenFromIsland);
    return () => {
      window.removeEventListener(ISLAND_OPEN_HISTORY_EVENT, onOpenFromIsland);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest("[data-activity-history-drawer]")) return;
      queueMicrotask(() => setOpen(false));
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={`Historial de cambios · ${section.label}`}
        className={`shrink-0 flex h-10 w-10 min-h-10 min-w-10 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] cursor-pointer ${triggerClassName}`}
      >
        <History className="w-4 h-4" />
      </button>
      <FluidDrawer
        open={open}
        onClose={() => setOpen(false)}
        ariaLabel={`Historial · ${section.label}`}
        closeAriaLabel="Cerrar historial"
        maxWidthClassName="sm:max-w-md"
        dataAttributes={{ "data-activity-history-drawer": "" }}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#E6E2D8] pb-4">
          <div className="flex min-w-0 items-center gap-2">
            <GitCommitHorizontal className="h-4 w-4 shrink-0 text-[var(--ui-accent-ink)]" />
            <h2 className="font-editorial truncate text-lg font-bold">
              Historial · {section.label}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Cerrar historial"
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#E6E2D8] bg-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain py-4 [-webkit-overflow-scrolling:touch]">
          {sectionLogs.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#9A968E]">
              Sin cambios registrados aún en {section.label}.
            </p>
          ) : (
            sectionLogs.map((entry) => {
              const tone = TONE_STYLES[getActionTone(entry.action)];
              const link = resolveEntryHref(entry.section, entry.target, clients);
              return (
                <EdgeLightCard
                  key={entry.id}
                  interactive
                  edgeColor={tone.edge}
                  className={`relative space-y-1.5 rounded-xl border px-3 py-2.5 transition-colors ${tone.card}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: tone.edge }}
                      />
                      <span className="truncate">{entry.actorName}</span>
                      <span
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold ${tone.badge}`}
                      >
                        {entry.action}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                      {entry.timestamp}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="break-words text-xs font-bold text-[var(--text-primary)]">
                        {entry.target}
                      </p>
                      {entry.detail && (
                        <p className="break-words text-[11px] text-[var(--text-secondary)]">
                          {formatAuditDetail(entry.detail)}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        router.push(link.href);
                      }}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-2 py-1 text-[10px] font-bold text-[var(--text-primary)] transition-colors hover:border-[var(--ui-accent)]/60 hover:text-[var(--ui-accent-ink)]"
                    >
                      <span>{link.label}</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </button>
                  </div>
                </EdgeLightCard>
              );
            })
          )}
        </div>
      </FluidDrawer>
    </>
  );
}