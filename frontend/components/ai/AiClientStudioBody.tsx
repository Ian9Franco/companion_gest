"use client";

import React, { useMemo, useState } from "react";
import { useAppStore } from "@/lib/store";
import {
  AI_PROMPT_PRESETS,
  AI_PROVIDERS,
  DEFAULT_AI_CONTEXT_SECTIONS,
  buildAiProviderLaunch,
  buildClientAiPrompt,
  loadAiPromptPrefs,
  saveAiPromptPrefs,
  type AiOutputToneId,
  type AiPromptContextSections,
  type AiPromptPresetId,
  type AiProviderId,
  type AiReportPeriod,
  type AiTimeWindowId,
} from "@/lib/ai/clientPromptBuilder";
import {
  copyTextToClipboard,
  useClientAiContext,
} from "@/lib/ai/useClientAiContext";
import { AiPresetSelector } from "@/components/clients/ai/AiPresetSelector";
import { AiContextControls } from "@/components/clients/ai/AiContextControls";
import { AiPromptEditor } from "@/components/clients/ai/AiPromptEditor";
import { AiSaveReplyPanel } from "@/components/clients/ai/AiSaveReplyPanel";
import { AiGenerateInlinePanel } from "@/components/ai/AiGenerateInlinePanel";
import { AiProviderFooter } from "@/components/clients/ai/AiProviderFooter";
import type { Client, TaskItem } from "@/lib/types";

interface AiClientStudioBodyProps {
  client: Client;
  clientTasks: TaskItem[];
  active: boolean;
  initialPreset?: AiPromptPresetId;
  initialWindowPreset?: AiTimeWindowId;
  initialExtraNotes?: string;
  reportPeriod?: AiReportPeriod | null;
}

export function AiClientStudioBody({
  client,
  clientTasks,
  active,
  initialPreset,
  initialWindowPreset,
  initialExtraNotes = "",
  reportPeriod = null,
}: AiClientStudioBodyProps) {
  const { addDirectClientNote } = useAppStore();

  const initialPrefs = useMemo(() => loadAiPromptPrefs(), []);
  const [preset, setPreset] = useState<AiPromptPresetId>(
    initialPreset ?? initialPrefs.preset,
  );
  const [windowPreset, setWindowPreset] = useState<AiTimeWindowId>(
    initialWindowPreset ?? initialPrefs.windowPreset,
  );
  const [tone, setTone] = useState<AiOutputToneId>(initialPrefs.tone);
  const [compact, setCompact] = useState<boolean>(initialPrefs.compact);
  const [favoriteProvider, setFavoriteProvider] = useState<AiProviderId>(
    initialPrefs.provider,
  );
  const [sections, setSections] = useState<AiPromptContextSections>(
    DEFAULT_AI_CONTEXT_SECTIONS,
  );
  const [extraNotes, setExtraNotes] = useState(initialExtraNotes);
  const [customQuestion, setCustomQuestion] = useState("");
  const [customPrompt, setCustomPrompt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [launchNotice, setLaunchNotice] = useState<string | null>(null);

  const {
    metaOverview,
    metaChanges,
    tiendanubeSnapshot,
    competitors,
    notesForClient,
    isLoadingContext,
    contextChips,
  } = useClientAiContext({
    client,
    clientTasks,
    windowPreset,
    enabled: active,
  });

  const generatedPrompt = useMemo(
    () =>
      buildClientAiPrompt(preset, {
        client,
        windowPreset,
        windowDays: windowPreset === 30 ? 30 : 7,
        meta: metaOverview,
        metaChanges,
        tiendanube: tiendanubeSnapshot,
        competitors,
        tasks: clientTasks,
        notes: notesForClient,
        sections,
        extraNotes,
        customQuestion,
        tone,
        compact,
        reportPeriod,
      }),
    [
      preset,
      client,
      windowPreset,
      metaOverview,
      metaChanges,
      tiendanubeSnapshot,
      competitors,
      clientTasks,
      notesForClient,
      sections,
      extraNotes,
      customQuestion,
      tone,
      compact,
      reportPeriod,
    ],
  );

  const activePrompt = customPrompt ?? generatedPrompt;
  const isEdited = customPrompt !== null && customPrompt !== generatedPrompt;

  const orderedProviders = useMemo(() => {
    const fav = AI_PROVIDERS.find((p) => p.id === favoriteProvider);
    const rest = AI_PROVIDERS.filter((p) => p.id !== favoriteProvider);
    return fav ? [fav, ...rest] : AI_PROVIDERS;
  }, [favoriteProvider]);

  const handleSelectPreset = (nextPreset: AiPromptPresetId) => {
    setPreset(nextPreset);
    saveAiPromptPrefs({ preset: nextPreset });
    setCustomPrompt(null);
    setLaunchNotice(null);
  };

  const handleSelectWindow = (next: AiTimeWindowId) => {
    setWindowPreset(next);
    saveAiPromptPrefs({
      windowPreset: next,
      windowDays: next === 30 ? 30 : 7,
    });
    setCustomPrompt(null);
  };

  const handleChangeTone = (next: AiOutputToneId) => {
    setTone(next);
    saveAiPromptPrefs({ tone: next });
    setCustomPrompt(null);
  };

  const handleToggleCompact = () => {
    setCompact((prev) => {
      const next = !prev;
      saveAiPromptPrefs({ compact: next });
      return next;
    });
    setCustomPrompt(null);
  };

  const handleToggleSection = (key: keyof AiPromptContextSections) => {
    setSections((prev) => ({ ...prev, [key]: !prev[key] }));
    setCustomPrompt(null);
  };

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
        ? `Abriendo ${providerMeta?.label ?? "IA"} con el prompt cargado (también quedó copiado al portapapeles).`
        : `Prompt copiado al portapapeles — pegalo con Ctrl+V en ${providerMeta?.label ?? "la IA"}.`,
    );
  };

  const handleSaveReply = async (replyText: string): Promise<boolean> => {
    const presetMeta = AI_PROMPT_PRESETS.find((p) => p.id === preset);
    const dateTag = new Date().toLocaleDateString("es-AR", {
      day: "2-digit",
      month: "2-digit",
    });
    const noteBody = `[IA · ${presetMeta?.shortLabel ?? "Análisis"} · ${dateTag}]\n${replyText}`;
    const targetSection =
      preset === "pauta_diagnostico" || preset === "prep_reunion"
        ? "marketing"
        : "summary";
    return addDirectClientNote(client.id, noteBody, targetSection, false);
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
        <AiPresetSelector value={preset} onChange={handleSelectPreset} />

        <AiContextControls
          chips={contextChips}
          sections={sections}
          onToggleSection={handleToggleSection}
          windowPreset={windowPreset}
          onChangeWindowPreset={handleSelectWindow}
          tone={tone}
          onChangeTone={handleChangeTone}
          compact={compact}
          onToggleCompact={handleToggleCompact}
          extraNotes={extraNotes}
          onChangeExtraNotes={(next) => {
            setExtraNotes(next);
            setCustomPrompt(null);
          }}
          showCustomQuestion={preset === "pregunta_libre"}
          customQuestion={customQuestion}
          onChangeCustomQuestion={(next) => {
            setCustomQuestion(next);
            setCustomPrompt(null);
          }}
        />

        <AiPromptEditor
          value={activePrompt}
          onChange={setCustomPrompt}
          isLoadingContext={isLoadingContext}
          isEdited={isEdited}
          onReset={() => setCustomPrompt(null)}
          launchNotice={launchNotice}
        />

        <AiGenerateInlinePanel
          clientId={client.id}
          clientName={client.name}
          preset={preset}
          presetLabel={AI_PROMPT_PRESETS.find((p) => p.id === preset)?.shortLabel ?? "Análisis"}
          windowDays={windowPreset === 30 ? 30 : 7}
          prompt={activePrompt}
        />

        <AiSaveReplyPanel onSave={handleSaveReply} />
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
