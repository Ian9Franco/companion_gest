"use client";

import React, { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { AlertTriangle, Layers, MessageSquarePlus } from "lucide-react";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import {
  AI_PORTFOLIO_PRESETS,
  AI_PROVIDERS,
  buildAiProviderLaunch,
  loadAiPromptPrefs,
  saveAiPromptPrefs,
  type AiOutputToneId,
  type AiPortfolioPresetId,
  type AiProviderId,
} from "@/lib/ai/clientPromptBuilder";
import {
  buildPortfolioAiPrompt,
  summarizePortfolioClients,
} from "@/lib/ai/portfolioPromptBuilder";
import { copyTextToClipboard } from "@/lib/ai/useClientAiContext";
import { AiContextControls } from "@/components/clients/ai/AiContextControls";
import { AiPromptEditor } from "@/components/clients/ai/AiPromptEditor";
import { AiProviderFooter } from "@/components/clients/ai/AiProviderFooter";
import type { Client, TaskItem } from "@/lib/types";

interface AiPortfolioStudioBodyProps {
  agencyName: string;
  clients: Client[];
  tasks: TaskItem[];
  notesCountByClient: Record<string, number>;
  initialPortfolioPreset?: AiPortfolioPresetId;
  initialExtraNotes?: string;
}

export function AiPortfolioStudioBody({
  agencyName,
  clients,
  tasks,
  notesCountByClient,
  initialPortfolioPreset = "cartera_priorizacion",
  initialExtraNotes = "",
}: AiPortfolioStudioBodyProps) {
  const initialPrefs = useMemo(() => loadAiPromptPrefs(), []);
  const [preset, setPreset] = useState<AiPortfolioPresetId>(initialPortfolioPreset);
  const [tone, setTone] = useState<AiOutputToneId>(initialPrefs.tone);
  const [compact, setCompact] = useState<boolean>(initialPrefs.compact);
  const [favoriteProvider, setFavoriteProvider] = useState<AiProviderId>(
    initialPrefs.provider,
  );
  const [customQuestion, setCustomQuestion] = useState("");
  const [extraNotes, setExtraNotes] = useState(initialExtraNotes);
  const [customPrompt, setCustomPrompt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [launchNotice, setLaunchNotice] = useState<string | null>(null);

  const summaryRows = useMemo(
    () => summarizePortfolioClients(clients, tasks, notesCountByClient),
    [clients, tasks, notesCountByClient],
  );
  const activePautaCount = useMemo(
    () => summaryRows.filter((r) => r.activeCampaigns > 0).length,
    [summaryRows],
  );
  const alertAdsCount = useMemo(
    () => summaryRows.reduce((s, r) => s + r.alertAds, 0),
    [summaryRows],
  );

  const generatedPrompt = useMemo(
    () =>
      buildPortfolioAiPrompt(preset, {
        agencyName,
        clients,
        tasks,
        notesCountByClient,
        tone,
        compact,
        customQuestion,
        extraNotes,
      }),
    [agencyName, clients, compact, customQuestion, extraNotes, notesCountByClient, preset, tasks, tone],
  );

  const activePrompt = customPrompt ?? generatedPrompt;
  const isEdited = customPrompt !== null && customPrompt !== generatedPrompt;

  const orderedProviders = useMemo(() => {
    const fav = AI_PROVIDERS.find((p) => p.id === favoriteProvider);
    const rest = AI_PROVIDERS.filter((p) => p.id !== favoriteProvider);
    return fav ? [fav, ...rest] : AI_PROVIDERS;
  }, [favoriteProvider]);

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(activePrompt);
    if (ok) {
      setCopied(true);
      setLaunchNotice(null);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  const handleOpenProvider = async (providerId: AiProviderId) => {
    setFavoriteProvider(providerId);
    saveAiPromptPrefs({ provider: providerId });

    const providerMeta = AI_PROVIDERS.find((p) => p.id === providerId);
    const { url, passedViaUrl } = buildAiProviderLaunch(providerId, activePrompt);
    await copyTextToClipboard(activePrompt);
    window.open(url, "_blank", "noopener,noreferrer");

    setLaunchNotice(
      passedViaUrl
        ? `Abriendo ${providerMeta?.label ?? "IA"} con el brief cargado (también quedó copiado).`
        : `Brief copiado al portapapeles — pegalo con Ctrl+V en ${providerMeta?.label ?? "la IA"}.`,
    );
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
        {/* KPIs rápidos de cartera */}
        <div className="grid grid-cols-3 gap-2">
          <div className="ai-preset-card rounded-2xl px-3 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Clientes
            </p>
            <p className="mt-0.5 text-lg font-black text-[var(--text-primary)] tabular-nums">
              {summaryRows.length}
            </p>
          </div>
          <div className="ai-preset-card rounded-2xl px-3 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Con pauta
            </p>
            <p className="mt-0.5 text-lg font-black text-[var(--text-primary)] tabular-nums">
              {activePautaCount}
            </p>
          </div>
          <div className="ai-preset-card rounded-2xl px-3 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1">
              {alertAdsCount > 0 && <AlertTriangle className="w-3 h-3 text-amber-500" />}
              Alertas
            </p>
            <p
              className={`mt-0.5 text-lg font-black tabular-nums ${
                alertAdsCount > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-[var(--text-primary)]"
              }`}
            >
              {alertAdsCount}
            </p>
          </div>
        </div>

        {/* Presets de cartera */}
        <div
          className="grid grid-cols-1 sm:grid-cols-2 gap-2"
          role="radiogroup"
          aria-label="Tipo de brief de cartera"
        >
          {AI_PORTFOLIO_PRESETS.map((item) => {
            const active = preset === item.id;
            const Icon = item.id === "cartera_priorizacion" ? Layers : MessageSquarePlus;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={active}
                data-active={active ? "true" : "false"}
                onClick={() => {
                  setPreset(item.id);
                  setCustomPrompt(null);
                  setLaunchNotice(null);
                }}
                {...edgeLightProps<HTMLButtonElement>()}
                className="ui-edge-light ai-preset-card group text-left rounded-2xl p-3 cursor-pointer motion-safe:hover:-translate-y-0.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <span
                      className={`flex size-6 shrink-0 items-center justify-center rounded-lg border ${
                        active
                          ? "ui-modal-icon-badge"
                          : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 text-[var(--text-muted)]"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-xs font-extrabold text-[var(--text-primary)] truncate">
                      {item.label}
                    </span>
                  </span>
                  {active && (
                    <motion.span
                      layoutId="ai-portfolio-preset-dot"
                      transition={MOTION_SPRINGS.snappy}
                      className="size-2 rounded-full shrink-0"
                      style={{ backgroundColor: "var(--ui-accent-ink)" }}
                    />
                  )}
                </div>
                <p className="mt-1.5 text-[11px] text-[var(--text-muted)] leading-snug">
                  {item.description}
                </p>
              </button>
            );
          })}
        </div>

        <AiContextControls
          tone={tone}
          onChangeTone={(next) => {
            setTone(next);
            saveAiPromptPrefs({ tone: next });
            setCustomPrompt(null);
          }}
          compact={compact}
          onToggleCompact={() => {
            setCompact((prev) => {
              const next = !prev;
              saveAiPromptPrefs({ compact: next });
              return next;
            });
            setCustomPrompt(null);
          }}
          extraNotes={extraNotes}
          onChangeExtraNotes={(next) => {
            setExtraNotes(next);
            setCustomPrompt(null);
          }}
          showCustomQuestion={preset === "cartera_libre"}
          customQuestion={customQuestion}
          onChangeCustomQuestion={(next) => {
            setCustomQuestion(next);
            setCustomPrompt(null);
          }}
          customQuestionPlaceholder="Escribí tu consulta sobre toda la cartera (ej. «¿Dónde reasignamos horas de diseño esta semana?»)"
        />

        <AiPromptEditor
          value={activePrompt}
          onChange={setCustomPrompt}
          isLoadingContext={false}
          isEdited={isEdited}
          onReset={() => setCustomPrompt(null)}
          launchNotice={launchNotice}
        />
      </div>

      <footer className="ui-modal-footer px-5 py-3.5 shrink-0">
        <AiProviderFooter
          copied={copied}
          onCopy={() => void handleCopy()}
          providers={orderedProviders}
          favoriteProvider={favoriteProvider}
          onOpenProvider={(id) => void handleOpenProvider(id)}
        />
      </footer>
    </div>
  );
}
