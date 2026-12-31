"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { buildClientCampaignManagerHref } from "@/lib/planner/phase3Signals";
import {
  buildMetaAdAccountCampaignsUrl,
  buildMetaAdsManagerUrl,
} from "@/lib/meta/adsManagerUrl";
import { AlertTriangle, ExternalLink, FolderOpen, Megaphone, X } from "lucide-react";
import type { ClientCampaign, TaskItem } from "@/lib/types";
import { publicationOf } from "@/lib/taskWorkflow";
import {
  buildPromotedAdTaskInput,
  rankMetaCampaignsForPromote,
  readLastPromoteSelection,
  resolveDurationPresetDate,
  writeLastPromoteSelection,
} from "@/lib/planner/promoteToAd";

interface PromoteToAdModalProps {
  sourceTask: TaskItem | null;
  campaigns?: ClientCampaign[];
  adAccountId?: string | null;
  businessId?: string | null;
  flavorId?: string | null;
  clientName?: string;
  createdBy: string;
  onClose: () => void;
  onConfirm: (payload: Omit<TaskItem, "id">) => void;
}

export function PromoteToAdModal({
  sourceTask,
  campaigns,
  adAccountId,
  businessId,
  flavorId,
  clientName,
  createdBy,
  onClose,
  onConfirm,
}: PromoteToAdModalProps) {
  return (
    <AnimatePresence>
      {sourceTask && (
        <PromoteToAdModalBody
          key={sourceTask.id}
          sourceTask={sourceTask}
          campaigns={campaigns}
          adAccountId={adAccountId}
          businessId={businessId}
          flavorId={flavorId}
          clientName={clientName}
          createdBy={createdBy}
          onClose={onClose}
          onConfirm={onConfirm}
        />
      )}
    </AnimatePresence>
  );
}

function PromoteToAdModalBody({
  sourceTask,
  campaigns,
  adAccountId,
  businessId,
  flavorId,
  clientName,
  createdBy,
  onClose,
  onConfirm,
}: Omit<PromoteToAdModalProps, "sourceTask"> & { sourceTask: TaskItem }) {
  const [includePaused, setIncludePaused] = useState(false);
  const ranked = useMemo(
    () => rankMetaCampaignsForPromote(campaigns, { includePaused }),
    [campaigns, includePaused],
  );

  const initialLast = useMemo(
    () => readLastPromoteSelection(flavorId, sourceTask.clientId),
    [flavorId, sourceTask.clientId],
  );

  const [selectedCampaignId, setSelectedCampaignId] = useState<string>(() => {
    if (initialLast && ranked.some((c) => c.id === initialLast.campaignId)) {
      return initialLast.campaignId;
    }
    return ranked[0]?.id ?? "";
  });

  const selectedCampaign = useMemo(
    () => ranked.find((c) => c.id === selectedCampaignId) ?? ranked[0] ?? null,
    [ranked, selectedCampaignId],
  );

  const [selectedAdSetId, setSelectedAdSetId] = useState<string>(() => {
    if (
      initialLast?.adSetId &&
      selectedCampaign?.adSets.some((s) => s.id === initialLast.adSetId)
    ) {
      return initialLast.adSetId;
    }
    return selectedCampaign?.adSets[0]?.id ?? "";
  });

  const selectedAdSet = useMemo(
    () =>
      selectedCampaign?.adSets.find((s) => s.id === selectedAdSetId) ??
      selectedCampaign?.adSets[0] ??
      null,
    [selectedCampaign, selectedAdSetId],
  );

  const isSourcePublished = publicationOf(sourceTask) === "publicada";
  const [startDayOffset, setStartDayOffset] = useState<0 | 1>(0);
  const [endDate, setEndDate] = useState<string>(
    () => (selectedCampaign?.endDate ?? "").slice(0, 10),
  );
  const [endTime, setEndTime] = useState<string>("");

  const handleSelectCampaign = (campId: string) => {
    setSelectedCampaignId(campId);
    const camp = ranked.find((c) => c.id === campId);
    setSelectedAdSetId(camp?.adSets[0]?.id ?? "");
    if (camp?.endDate) {
      setEndDate(camp.endDate.slice(0, 10));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCampaign) {
      writeLastPromoteSelection(flavorId, sourceTask.clientId, {
        campaignId: selectedCampaign.id,
        adSetId: selectedAdSet?.id,
      });
    }
    onConfirm(
      buildPromotedAdTaskInput({
        sourceTask,
        campaign: selectedCampaign,
        adSet: selectedAdSet,
        startDayOffset,
        endDate,
        endTime,
        createdBy,
      }),
    );
    onClose();
  };

  const applyPreset = (preset: "continuous" | "7d" | "14d" | "end_of_month" | "campaign_end") => {
    setEndDate(
      resolveDurationPresetDate(
        sourceTask,
        startDayOffset,
        preset,
        selectedCampaign?.endDate,
      ),
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-[170] flex items-center justify-center bg-black/45 p-4 backdrop-blur-sm"
    >
      <motion.form
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="centro-ia-shell w-full max-w-lg space-y-4 rounded-3xl border border-[var(--border-subtle)] p-5 shadow-2xl max-h-[88vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 border border-indigo-500/25">
              <Megaphone className="size-4" />
            </span>
            <div className="min-w-0">
              <h3 className="font-editorial text-base font-bold text-[var(--text-primary)] truncate">
                Pautar publicación
              </h3>
              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                {clientName ? `${clientName} · ` : ""}
                {sourceTask.title?.trim() || "Sin título"}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Link
              href={buildClientCampaignManagerHref(
                sourceTask.clientId,
                selectedCampaign ? { entityName: selectedCampaign.name, entityLevel: "campaña" } : undefined,
              )}
              onClick={onClose}
              className="inline-flex h-8 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-[10.5px] font-bold text-[var(--text-secondary)] hover:border-indigo-400/60 hover:text-[var(--text-primary)]"
              title="Ir al Dossier del cliente (Marketing & Ads)"
            >
              <FolderOpen className="size-3" />
              <span className="hidden sm:inline">Dossier</span>
            </Link>
            {(() => {
              const metaUrl =
                (selectedCampaign?.externalId && adAccountId
                  ? buildMetaAdsManagerUrl({
                      adAccountId,
                      businessId,
                      entityLevel: selectedAdSet?.externalId ? "adset" : "campaign",
                      entityId: selectedAdSet?.externalId ?? selectedCampaign.externalId,
                      campaignId: selectedCampaign.externalId,
                    })
                  : null) ?? buildMetaAdAccountCampaignsUrl(adAccountId);
              if (!metaUrl) return null;
              return (
                <a
                  href={metaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl bg-indigo-600 px-2.5 text-[10.5px] font-bold text-white hover:bg-indigo-700"
                  title="Abrir Administrador de anuncios de Meta en nueva pestaña"
                >
                  <span className="hidden sm:inline">Meta Ads</span>
                  <ExternalLink className="size-3" />
                </a>
              );
            })()}
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Coherencia orgánico -> pauta */}
        {!isSourcePublished && (
          <div className="flex items-start gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            <div className="space-y-1.5">
              <p>
                Esta pieza todavía no figura como <strong>Publicada</strong>. Podés dejar el anuncio listo para el mismo día o al día siguiente.
              </p>
              <div className="flex gap-1.5">
                {([0, 1] as const).map((offset) => (
                  <button
                    key={offset}
                    type="button"
                    onClick={() => setStartDayOffset(offset)}
                    className={`cursor-pointer rounded-lg border px-2 py-0.5 text-[10.5px] font-bold ${
                      startDayOffset === offset
                        ? "border-amber-600/50 bg-amber-500/25 text-amber-900 dark:text-amber-100"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 text-[var(--text-secondary)]"
                    }`}
                  >
                    {offset === 0 ? "Mismo día" : "Día siguiente"}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Selector de campañas Meta */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
              Campaña de Meta Ads (Tráfico e Interacción primero)
            </span>
            <label className="flex cursor-pointer items-center gap-1.5 text-[10.5px] font-semibold text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={includePaused}
                onChange={(e) => setIncludePaused(e.target.checked)}
                className="size-3 accent-indigo-600"
              />
              Ver pausadas
            </label>
          </div>

          {ranked.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-3 text-[11px] text-[var(--text-muted)]">
              No hay campañas de Meta Ads {includePaused ? "" : "activas "}sincronizadas para este cliente. Igual podés crear la entrada de pauta y completar la campaña después.
            </p>
          ) : (
            <div className="max-h-36 space-y-1.5 overflow-y-auto pr-0.5">
              {ranked.map((camp) => {
                const selected = selectedCampaign?.id === camp.id;
                const isPriority = camp.priorityScore >= 85;
                return (
                  <button
                    key={camp.id}
                    type="button"
                    onClick={() => handleSelectCampaign(camp.id)}
                    className={`w-full cursor-pointer rounded-xl border px-3 py-2 text-left transition-colors ${
                      selected
                        ? "border-indigo-500 bg-indigo-500/12"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 hover:border-indigo-400/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-[var(--text-primary)]">
                        {camp.name}
                      </span>
                      <span
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[9.5px] font-extrabold ${
                          isPriority
                            ? "bg-indigo-500/20 text-indigo-700 dark:text-indigo-200"
                            : "bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                        }`}
                      >
                        {camp.objective}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                      {camp.status === "activa" ? "Activa" : "Pausada"}
                      {camp.dailyBudget ? ` · ${camp.dailyBudget}/día` : camp.monthlyBudget ? ` · ${camp.monthlyBudget}` : ""}
                      {camp.endDate ? ` · Fin ${camp.endDate.slice(0, 10)}` : ""}
                      {` · ${camp.adSets.length} ${camp.adSets.length === 1 ? "conjunto" : "conjuntos"}`}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selector de conjuntos dentro de la campaña */}
        {selectedCampaign && selectedCampaign.adSets.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
              Conjunto de anuncios
            </span>
            <div className="max-h-32 space-y-1.5 overflow-y-auto pr-0.5">
              {selectedCampaign.adSets.map((set) => {
                const selected = selectedAdSet?.id === set.id;
                return (
                  <button
                    key={set.id}
                    type="button"
                    onClick={() => setSelectedAdSetId(set.id)}
                    className={`w-full cursor-pointer rounded-xl border px-3 py-1.5 text-left transition-colors ${
                      selected
                        ? "border-indigo-500 bg-indigo-500/10"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 hover:border-indigo-400/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11.5px] font-bold text-[var(--text-primary)]">
                        {set.name}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                        {set.activeAdsCount} activos
                      </span>
                    </div>
                    <p className="truncate text-[10px] text-[var(--text-muted)]">
                      {set.dailyBudget ? `${set.dailyBudget}/día · ` : ""}
                      {set.audienceLabel || "Sin público resumido"}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Fecha y hora de finalización opcional */}
        <div className="space-y-2">
          <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
            Finalización del anuncio (opcional)
          </span>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "continuous", label: "Continua" },
                { id: "7d", label: "+7 días" },
                { id: "14d", label: "+14 días" },
                { id: "end_of_month", label: "Fin de mes" },
              ] as const
            ).map((chip) => (
              <button
                key={chip.id}
                type="button"
                onClick={() => applyPreset(chip.id)}
                className="centro-ia-card cursor-pointer rounded-lg px-2 py-1 text-[10.5px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {chip.label}
              </button>
            ))}
            {selectedCampaign?.endDate && (
              <button
                type="button"
                onClick={() => applyPreset("campaign_end")}
                className="cursor-pointer rounded-lg border border-indigo-500/35 bg-indigo-500/10 px-2 py-1 text-[10.5px] font-bold text-indigo-700 dark:text-indigo-300"
              >
                Fin campaña
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs tabular-nums focus:border-indigo-500 focus:outline-none"
            />
            <input
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              placeholder="Hora fin"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs tabular-nums focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="centro-ia-card h-9 cursor-pointer rounded-xl px-3.5 text-xs font-bold text-[var(--text-secondary)]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white hover:bg-indigo-700"
          >
            <Megaphone className="size-3.5" />
            Crear entrada de pauta
          </button>
        </div>
      </motion.form>
    </motion.div>
  );
}
