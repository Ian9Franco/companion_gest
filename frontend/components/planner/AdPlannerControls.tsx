"use client";

import React from "react";
import { motion } from "framer-motion";
import { buildClientCampaignManagerHref } from "@/lib/planner/phase3Signals";
import { ExternalLink, Megaphone } from "lucide-react";
import {
  AD_OBJECTIVE_SUGGESTIONS,
  AD_PLATFORMS,
  AD_PLATFORM_STATUS_META,
  patchAdPlanFields,
  patchAdPlatformStatus,
  type AdPlatform,
} from "@/lib/planner/adEntry";
import type { PlatformPublishStatus, TaskItem } from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";

/**
 * Ranuras compactas de plataformas de pauta en la fila del Planificador.
 * Mismo ancho total (`w-[14.25rem]`) que las 8 redes orgánicas para mantener alineación de columnas.
 */
export function AgendaAdPlatformSlots({
  task,
  onCycle,
  className = "agenda-networks w-[14.25rem] max-w-[14.25rem] shrink-0 items-center gap-1 justify-start box-border overflow-hidden",
}: {
  task: TaskItem;
  onCycle: (task: TaskItem, platform: AdPlatform, remove?: boolean) => void;
  className?: string;
}) {
  return (
    <div className={className}>
      {AD_PLATFORMS.map((pl) => {
        const status = task.adPlan?.platforms?.[pl.id];
        if (!status) {
          return (
            <button
              key={pl.id}
              type="button"
              title={`${pl.label}: sin usar (clic para marcar A cargar)`}
              onClick={(e) => {
                e.stopPropagation();
                onCycle(task, pl.id);
              }}
              className="box-border shrink-0 rounded-md border border-dashed border-indigo-400/35 bg-indigo-500/[0.04] px-1.5 py-0.5 text-[10px] font-extrabold leading-none text-[var(--text-muted)] opacity-60 hover:opacity-100 hover:border-indigo-500/60 cursor-pointer transition-[opacity,border-color]"
            >
              {pl.shortLabel}
            </button>
          );
        }
        const meta = AD_PLATFORM_STATUS_META[status];
        return (
          <button
            key={pl.id}
            type="button"
            title={`${pl.label}: ${meta.label} (clic para rotar; tras En pauta vuelve a sin usar)`}
            onClick={(e) => {
              e.stopPropagation();
              onCycle(task, pl.id, status === "publicado");
            }}
            style={{
              backgroundColor: meta.bg,
              color: meta.fg,
              borderColor: meta.border,
            }}
            className="keep-light box-border shrink-0 rounded-md border-2 px-1.5 py-0.5 text-[10px] font-extrabold leading-none cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] transition-transform active:scale-95"
          >
            {pl.shortLabel}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Sección del inspector derecho exclusiva para entradas de tipo `Anuncio`:
 * plataformas de pauta, presupuesto, objetivo y público.
 */
export function AdPlanInspectorSection({
  task,
  patchDraft,
}: {
  task: TaskItem;
  patchDraft: (patch: Partial<TaskItem>) => void;
}) {
  const plan = task.adPlan ?? {};
  const activePlatforms = AD_PLATFORMS.filter(
    (p) => plan.platforms?.[p.id] !== undefined,
  );

  return (
    <div className="space-y-3 rounded-2xl border border-indigo-500/25 bg-indigo-500/[0.05] p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[10.5px] font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
          <Megaphone className="size-3.5" />
          <span>Configuración de pauta</span>
        </div>
        {task.clientId && (
          <a
            href={buildClientCampaignManagerHref(
              task.clientId,
              plan.campaignName
                ? { entityName: plan.campaignName, entityLevel: "campaña" }
                : undefined,
            )}
            className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/30 bg-[var(--bg-surface)]/80 px-2 py-0.5 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/10"
            title="Abrir Campaign Manager de este cliente"
          >
            <span>Campaign Manager</span>
            <ExternalLink className="size-2.5" />
          </a>
        )}
      </div>

      {plan.campaignName && (
        <div className="rounded-xl border border-indigo-500/25 bg-[var(--bg-surface)]/80 px-2.5 py-1.5 text-[10.5px] text-[var(--text-secondary)]">
          <span className="font-bold uppercase text-[9.5px] text-indigo-600 dark:text-indigo-300 block">
            Campaña vinculada
          </span>
          <span className="font-semibold text-[var(--text-primary)]">
            {plan.campaignName}
            {plan.adSetName ? ` › ${plan.adSetName}` : ""}
          </span>
        </div>
      )}

      {/* Plataformas de anuncios */}
      <div className="space-y-1.5">
        <label className="block text-[10.5px] font-bold uppercase text-[var(--text-muted)]">
          Plataforma de anuncios
        </label>
        <div className="flex flex-wrap gap-1.5">
          {AD_PLATFORMS.map((pl) => {
            const active = plan.platforms?.[pl.id] !== undefined;
            return (
              <motion.button
                key={pl.id}
                type="button"
                whileTap={{ scale: 0.92 }}
                transition={MOTION_SPRINGS.snappy}
                onClick={() => patchDraft(patchAdPlatformStatus(task, pl.id, active))}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-extrabold border-2 transition-colors cursor-pointer ${
                  active
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:border-indigo-400/60"
                }`}
              >
                {pl.label}
              </motion.button>
            );
          })}
        </div>

        {activePlatforms.length > 0 ? (
          <div className="space-y-1 pt-0.5">
            <p className="text-[10px] font-semibold text-[var(--text-muted)]">
              Estado por plataforma (clic para rotar):
            </p>
            <div className="flex flex-wrap gap-1.5">
              {activePlatforms.map((pl) => {
                const current: PlatformPublishStatus =
                  plan.platforms?.[pl.id] ?? "pendiente";
                const meta = AD_PLATFORM_STATUS_META[current];
                return (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => patchDraft(patchAdPlatformStatus(task, pl.id))}
                    style={{
                      backgroundColor: meta.bg,
                      color: meta.fg,
                      borderColor: meta.border,
                    }}
                    className="keep-light rounded-lg border-2 px-2.5 py-1 text-[11px] font-extrabold cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.35)] transition-transform active:scale-95"
                  >
                    {pl.shortLabel} · {meta.label}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <p className="text-[10px] text-[var(--text-muted)]">
            Elegí dónde corre este anuncio (ej. Meta Ads).
          </p>
        )}
      </div>

      {/* Presupuesto + Objetivo + Público */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <div>
          <label className="block text-[10px] font-bold uppercase text-[var(--text-muted)] mb-1">
            Presupuesto
          </label>
          <input
            type="text"
            value={plan.budget ?? ""}
            onChange={(e) => patchDraft(patchAdPlanFields(task, { budget: e.target.value }))}
            placeholder="Ej. $ 15.000/día"
            className="w-full rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-indigo-500"
          />
        </div>
        <div>
          <label className="block text-[10px] font-bold uppercase text-[var(--text-muted)] mb-1">
            Objetivo
          </label>
          <input
            type="text"
            list={`ad-objectives-${task.id}`}
            value={plan.objective ?? ""}
            onChange={(e) => patchDraft(patchAdPlanFields(task, { objective: e.target.value }))}
            placeholder="Ej. Mensajes / Ventas"
            className="w-full rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-indigo-500"
          />
          <datalist id={`ad-objectives-${task.id}`}>
            {AD_OBJECTIVE_SUGGESTIONS.map((opt) => (
              <option key={opt} value={opt} />
            ))}
          </datalist>
        </div>
      </div>

      <div>
        <label className="block text-[10px] font-bold uppercase text-[var(--text-muted)] mb-1">
          Público
        </label>
        <input
          type="text"
          value={plan.audience ?? ""}
          onChange={(e) => patchDraft(patchAdPlanFields(task, { audience: e.target.value }))}
          placeholder="Ej. 21-65 años · CABA y GBA · excl. Neuquén"
          className="w-full rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-indigo-500"
        />
      </div>
    </div>
  );
}
