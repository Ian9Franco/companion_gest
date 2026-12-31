"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ChevronDown, FileText, Image as ImageIcon, SlidersHorizontal, Sparkles } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { SlidingGroup } from "@/components/ui/SlidingGroup";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import {
  AI_PROMPT_PRESETS,
  AI_PROVIDERS,
  buildAiProviderLaunch,
  buildClientAiPrompt,
  getDefaultSectionsForPresets,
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
import { AiVisualCollageBar } from "@/components/clients/ai/AiVisualCollageBar";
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
  const initialPresets = useMemo<AiPromptPresetId[]>(
    () => (initialPreset ? [initialPreset] : initialPrefs.presets),
    [initialPreset, initialPrefs.presets],
  );
  const [presets, setPresets] = useState<AiPromptPresetId[]>(initialPresets);
  const [windowPreset, setWindowPreset] = useState<AiTimeWindowId>(
    initialWindowPreset ?? initialPrefs.windowPreset,
  );
  const [tone, setTone] = useState<AiOutputToneId>(initialPrefs.tone);
  const [compact, setCompact] = useState<boolean>(initialPrefs.compact);
  const [favoriteProvider, setFavoriteProvider] = useState<AiProviderId>(
    initialPrefs.provider,
  );
  const [sections, setSections] = useState<AiPromptContextSections>(() =>
    getDefaultSectionsForPresets(initialPresets),
  );
  const [extraNotes, setExtraNotes] = useState(initialExtraNotes);
  const [customQuestion, setCustomQuestion] = useState("");
  const [customPrompt, setCustomPrompt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [launchNotice, setLaunchNotice] = useState<string | null>(null);
  const [step, setStep] = useState<"build" | "collage" | "prompt">("build");
  const [showFilters, setShowFilters] = useState(false);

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

  const primaryPreset = presets[0] ?? "pauta_diagnostico";
  const combinedLabel = useMemo(
    () =>
      presets
        .map((id) => AI_PROMPT_PRESETS.find((p) => p.id === id)?.shortLabel ?? id)
        .join(" + "),
    [presets],
  );

  const generatedPrompt = useMemo(
    () =>
      buildClientAiPrompt(presets, {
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
      presets,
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

  const handleTogglePreset = (id: AiPromptPresetId) => {
    setPresets((prev) => {
      const exists = prev.includes(id);
      if (exists && prev.length === 1) return prev; // mantener al menos 1 intención activa
      const next = exists ? prev.filter((item) => item !== id) : [...prev, id];
      saveAiPromptPrefs({ preset: next[0]!, presets: next });
      setSections(getDefaultSectionsForPresets(next));
      return next;
    });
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
    const dateTag = new Date().toLocaleDateString("es-AR", {
      day: "2-digit",
      month: "2-digit",
    });
    const noteBody = `[IA · ${combinedLabel} · ${dateTag}]\n${replyText}`;
    const targetSection =
      presets.includes("pauta_diagnostico") || presets.includes("prep_reunion")
        ? "marketing"
        : "summary";
    return addDirectClientNote(client.id, noteBody, targetSection, false);
  };

  const hasVisualCollage = presets.includes("creativos_contenido") || sections.competitors;
  const activeSectionsCount = Object.values(sections).filter(Boolean).length;
  const totalSectionsCount = Object.keys(sections).length;
  const windowLabel =
    windowPreset === "mtd"
      ? "Mes actual"
      : windowPreset === "last_month"
        ? "Mes anterior"
        : `${windowPreset}d`;
  const toneLabel =
    tone === "whatsapp_corto" ? "WhatsApp" : tone === "ejecutivo" ? "Ejecutivo" : "Interno";
  const charLabel =
    activePrompt.length >= 1000
      ? `${(activePrompt.length / 1000).toFixed(1)}k`
      : `${activePrompt.length}`;

  return (
    <div className="flex flex-1 min-h-0 flex-col">
      {/* Navegación en 3 pasos limpios (evita apilar 8 bloques a la vez) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)]/60 px-5 py-2.5 shrink-0">
        <SlidingGroup
          aria-label="Pasos del prompt"
          className="centro-ia-tab-rail inline-flex items-center gap-0.5 rounded-2xl p-1"
        >
          <button
            type="button"
            aria-pressed={step === "build"}
            onClick={() => setStep("build")}
            className="ui-option inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold"
          >
            <Sparkles className="size-3.5" />
            1. Armar
          </button>
          <button
            type="button"
            aria-pressed={step === "collage"}
            onClick={() => setStep("collage")}
            className="ui-option inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold"
          >
            <ImageIcon className="size-3.5" />
            2. Collage
            {hasVisualCollage && (
              <span className="size-1.5 rounded-full bg-emerald-500" />
            )}
          </button>
          <button
            type="button"
            aria-pressed={step === "prompt"}
            onClick={() => setStep("prompt")}
            className="ui-option inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold"
          >
            <FileText className="size-3.5" />
            3. Prompt
            <span className="rounded-md bg-black/10 px-1 font-mono text-[9.5px] dark:bg-white/10">
              {charLabel}
            </span>
          </button>
        </SlidingGroup>

        <span className="hidden sm:inline text-[10.5px] font-semibold text-[var(--text-muted)]">
          {isLoadingContext ? "Cargando contexto..." : `${presets.length} ${presets.length === 1 ? "objetivo" : "objetivos"}`}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4">
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0.4, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="space-y-4"
          >
            {step === "build" && (
              <>
                <AiPresetSelector values={presets} onToggle={handleTogglePreset} />

                {presets.includes("pregunta_libre") && (
                  <div className="centro-ia-card space-y-1.5 rounded-2xl p-3.5">
                    <label
                      htmlFor="centro-ia-custom-q"
                      className="text-[10.5px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]"
                    >
                      Consulta puntual
                    </label>
                    <textarea
                      id="centro-ia-custom-q"
                      rows={2}
                      value={customQuestion}
                      onChange={(e) => {
                        setCustomQuestion(e.target.value);
                        setCustomPrompt(null);
                      }}
                      placeholder="Ej. ¿Conviene subir presupuesto 20% o abrir campaña de mensajes?"
                      className="centro-ia-well w-full resize-none rounded-xl px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--ui-accent)]/40"
                    />
                  </div>
                )}

                {/* Barra compacta de resumen + desplegable de ajustes avanzados */}
                <div className="centro-ia-card overflow-hidden rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setShowFilters((v) => !v)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-3 text-left text-xs"
                  >
                    <span className="flex min-w-0 items-center gap-2 font-bold text-[var(--text-primary)]">
                      <SlidersHorizontal className="size-3.5 shrink-0 text-[var(--ui-accent-ink)]" />
                      <span className="truncate">
                        {windowLabel} · {toneLabel} · {activeSectionsCount}/{totalSectionsCount} fuentes
                      </span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-[var(--text-secondary)]">
                      {showFilters ? "Ocultar" : "Ajustar"}
                      <ChevronDown
                        className={`size-3.5 transition-transform ${showFilters ? "rotate-180" : ""}`}
                      />
                    </span>
                  </button>

                  {showFilters && (
                    <div className="border-t border-[var(--border-subtle)]/60 px-3.5 py-3.5">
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
                        showCustomQuestion={false}
                        customQuestion={customQuestion}
                        onChangeCustomQuestion={(next) => {
                          setCustomQuestion(next);
                          setCustomPrompt(null);
                        }}
                      />
                    </div>
                  )}
                </div>

                {/* Siguiente paso claro */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  {hasVisualCollage && (
                    <button
                      type="button"
                      onClick={() => setStep("collage")}
                      className="centro-ia-card inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-[var(--text-primary)]"
                    >
                      <ImageIcon className="size-3.5" />
                      Ir a Collage
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setStep("prompt")}
                    {...edgeLightProps<HTMLButtonElement>()}
                    className="ui-edge-light ai-metal-btn inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold text-[var(--text-primary)]"
                  >
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      Ver prompt listo
                      <ArrowRight className="size-3.5" />
                    </span>
                  </button>
                </div>
              </>
            )}

            {step === "collage" && (
              <>
                <div className="centro-ia-card rounded-2xl p-3.5 text-xs text-[var(--text-secondary)]">
                  <p className="font-bold text-[var(--text-primary)]">
                    Grilla visual de {client.name} + competencia
                  </p>
                  <p className="mt-0.5 text-[11px] leading-relaxed">
                    Generá una imagen PNG en alta nitidez (portadas o carruseles completos por perfil) para pegarla con <strong>Ctrl+V</strong> junto al prompt en ChatGPT, Claude o Gemini.
                  </p>
                </div>

                <AiVisualCollageBar
                  clientId={client.id}
                  clientName={client.name}
                  competitors={competitors}
                />

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => setStep("prompt")}
                    {...edgeLightProps<HTMLButtonElement>()}
                    className="ui-edge-light ai-metal-btn inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold text-[var(--text-primary)]"
                  >
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      Ir al prompt
                      <ArrowRight className="size-3.5" />
                    </span>
                  </button>
                </div>
              </>
            )}

            {step === "prompt" && (
              <>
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
                  preset={primaryPreset}
                  presetLabel={combinedLabel}
                  windowDays={windowPreset === 30 ? 30 : 7}
                  prompt={activePrompt}
                />

                <AiSaveReplyPanel onSave={handleSaveReply} />
              </>
            )}
          </motion.div>
        </AnimatePresence>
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
