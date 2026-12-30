"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BookmarkPlus,
  Brain,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  GitFork,
  History,
  X,
} from "lucide-react";
import { FluidDrawer } from "@/components/ui/FluidDrawer";
import { AiMarkdownView } from "@/components/ui/AiMarkdownView";
import { AiProviderLogo } from "@/components/ui/AiProviderLogo";
import { MetalPromptBar } from "@/components/ui/metal-prompt-bar";
import {
  AiConversationsHistoryPopover,
  type SavedAiConversation,
  type SavedAiTurn,
} from "@/components/ai/AiConversationsHistoryPopover";
import {
  AI_AGENT_OPEN_EVENT,
  openAiPromptDrawer,
  type OpenAiAgentDrawerDetail,
} from "@/lib/ai/aiDrawerEvents";
import { AI_PROVIDER_DEFAULTS, type AiProviderId } from "@/lib/ai/providers/types";
import { copyTextToClipboard } from "@/lib/ai/useClientAiContext";
import { useAppStore } from "@/lib/store";

type AgentStatus = "idle" | "branching" | "choosing" | "answering" | "done" | "error";

interface AgentTurn extends SavedAiTurn {
  status: AgentStatus;
  error?: string | null;
}

const DEFAULT_BRANCHES = [
  { id: "context", title: "Cruzar contexto", note: "Meta, Tiendanube, notas y cambios.", score: 86 },
  { id: "diagnose", title: "Detectar cuellos", note: "ROAS, pacing, fatiga y alertas.", score: 93 },
  { id: "plan", title: "Plan ejecutable", note: "Priorizar acciones por impacto.", score: 96 },
];

export function AiAgentSessionDrawer() {
  const { addDirectClientNote } = useAppStore();

  const [open, setOpen] = useState(false);
  const [session, setSession] = useState<OpenAiAgentDrawerDetail | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState<string>("gemini-3.5-flash-lite");
  const [turns, setTurns] = useState<AgentTurn[]>([]);
  const [savedChats, setSavedChats] = useState<SavedAiConversation[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [showThinking, setShowThinking] = useState(true);
  const [branchesExpanded, setBranchesExpanded] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const busy = turns.some(
    (t) => t.role === "assistant" && (t.status === "branching" || t.status === "choosing" || t.status === "answering"),
  );

  const loadConversations = useCallback(async () => {
    try {
      const res = await fetch("/api/ai/conversations", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { ok?: boolean; conversations?: SavedAiConversation[] };
      if (data.ok && Array.isArray(data.conversations)) {
        setSavedChats(data.conversations);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const persistConversation = useCallback(
    async (
      detail: OpenAiAgentDrawerDetail,
      model: string,
      allTurns: AgentTurn[],
      existingId: string | null,
    ) => {
      const serializable: SavedAiTurn[] = allTurns
        .filter((t) => t.content.trim())
        .map((t) => ({
          id: t.id,
          role: t.role,
          content: t.content,
          thinking: t.thinking,
          displayLabel: t.displayLabel,
          timestamp: t.timestamp,
          latencyMs: t.latencyMs ?? null,
        }));
      if (serializable.length === 0) return;

      const title = `${detail.clientName} · ${detail.presetLabel}`;
      try {
        const res = await fetch("/api/ai/conversations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: existingId,
            clientId: detail.clientId,
            clientName: detail.clientName,
            preset: detail.preset,
            presetLabel: detail.presetLabel,
            provider: detail.provider,
            modelId: model,
            title,
            messages: serializable,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; id?: string | null };
        if (data.ok && data.id) {
          setConversationId(data.id);
          void loadConversations();
        }
      } catch {
        /* ignore */
      }
    },
    [loadConversations],
  );

  const stopStream = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setTurns((prev) =>
      prev.map((t) =>
        t.role === "assistant" && (t.status === "branching" || t.status === "choosing" || t.status === "answering")
          ? { ...t, status: "done" }
          : t,
      ),
    );
  }, []);

  const runStream = useCallback(
    async (
      detail: OpenAiAgentDrawerDetail,
      promptToSend: string,
      userLabel: string,
      isInitial: boolean,
      modelToUse: string,
      currentConvId: string | null,
      priorTurns: AgentTurn[],
    ) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const nowIso = new Date().toISOString();
      const assistantId = `a-${Date.now()}`;
      const newAssistant: AgentTurn = {
        id: assistantId,
        role: "assistant",
        displayLabel: modelToUse,
        content: "",
        thinking: "",
        timestamp: nowIso,
        status: "branching",
      };

      const nextBase: AgentTurn[] = isInitial
        ? [newAssistant]
        : [
            ...priorTurns,
            {
              id: `u-${Date.now()}`,
              role: "user",
              displayLabel: "Vos",
              content: userLabel,
              timestamp: nowIso,
              status: "done",
            },
            newAssistant,
          ];
      setTurns(nextBase);

      let latestContent = "";
      let latestThinking = "";
      let latestModel = modelToUse;
      let latestLatency: number | null = null;

      try {
        const res = await fetch("/api/ai/generate/stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            credentialId: detail.credentialId,
            modelOverride: modelToUse,
            clientId: detail.clientId,
            preset: detail.preset,
            windowDays: detail.windowDays,
            prompt: promptToSend,
          }),
        });

        if (!res.ok || !res.body) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          setTurns((prev) =>
            prev.map((t) =>
              t.id === assistantId
                ? { ...t, status: "error", error: data.error || "No se pudo iniciar la generación." }
                : t,
            ),
          );
          return;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let currentEvent = "message";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            if (line.startsWith("event:")) {
              currentEvent = line.slice(6).trim();
              continue;
            }
            if (!line.startsWith("data:")) continue;
            const raw = line.slice(5).trim();
            if (!raw) continue;
            try {
              const payload = JSON.parse(raw) as {
                delta?: string;
                modelId?: string;
                latencyMs?: number;
                error?: string;
              };
              if (currentEvent === "meta" && payload.modelId) {
                latestModel = payload.modelId;
                setTurns((prev) =>
                  prev.map((t) =>
                    t.id === assistantId ? { ...t, displayLabel: latestModel, status: "choosing" } : t,
                  ),
                );
              } else if (currentEvent === "thinking" && payload.delta) {
                latestThinking += payload.delta;
                setTurns((prev) =>
                  prev.map((t) =>
                    t.id === assistantId ? { ...t, thinking: latestThinking, status: "choosing" } : t,
                  ),
                );
              } else if (currentEvent === "text" && payload.delta) {
                latestContent += payload.delta;
                setTurns((prev) =>
                  prev.map((t) =>
                    t.id === assistantId ? { ...t, content: latestContent, status: "answering" } : t,
                  ),
                );
              } else if (currentEvent === "done") {
                latestLatency = payload.latencyMs ?? null;
                const finalized = nextBase.map((t) =>
                  t.id === assistantId
                    ? {
                        ...t,
                        displayLabel: latestModel,
                        content: latestContent,
                        thinking: latestThinking,
                        latencyMs: latestLatency,
                        status: "done" as AgentStatus,
                      }
                    : t,
                );
                setTurns(finalized);
                void persistConversation(detail, latestModel, finalized, currentConvId);
              } else if (currentEvent === "error" && payload.error) {
                setTurns((prev) =>
                  prev.map((t) =>
                    t.id === assistantId ? { ...t, status: "error", error: payload.error } : t,
                  ),
                );
              }
            } catch {
              /* skip malformed chunk */
            }
          }
        }
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setTurns((prev) =>
          prev.map((t) =>
            t.id === assistantId
              ? { ...t, status: "error", error: "Error de red durante la respuesta." }
              : t,
          ),
        );
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
      }
    },
    [persistConversation],
  );

  useEffect(() => {
    const onOpen = (ev: Event) => {
      const detail = (ev as CustomEvent<OpenAiAgentDrawerDetail>).detail;
      if (!detail?.prompt) return;
      setSession(detail);
      setConversationId(null);
      setSelectedModel(detail.modelId || "gemini-3.5-flash-lite");
      setHistoryOpen(false);
      setOpen(true);
      setSavedId(null);
      setCopiedId(null);
      void loadConversations();
      void runStream(detail, detail.prompt, detail.presetLabel, true, detail.modelId || "gemini-3.5-flash-lite", null, []);
    };
    window.addEventListener(AI_AGENT_OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener(AI_AGENT_OPEN_EVENT, onOpen);
      abortRef.current?.abort();
    };
  }, [runStream, loadConversations]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !busy) return;
    el.scrollTop = el.scrollHeight;
  }, [turns, busy]);

  const handleFollowUp = (question: string) => {
    if (!session || busy) return;
    const lastAnswer = [...turns].reverse().find((t) => t.role === "assistant" && t.content)?.content ?? "";
    const composed = [
      "Contexto del análisis previo (resumido):",
      session.prompt.slice(0, 6000),
      lastAnswer ? `\nÚltima respuesta dada:\n${lastAnswer.slice(0, 4000)}` : "",
      `\nNueva pregunta de seguimiento del equipo sobre ${session.clientName}:\n${question}`,
    ]
      .filter(Boolean)
      .join("\n");
    void runStream(session, composed, question, false, selectedModel, conversationId, turns);
  };

  const handleSelectSavedChat = (conv: SavedAiConversation) => {
    stopStream();
    setConversationId(conv.id);
    setSelectedModel(conv.model_id);
    setSession((prev) => ({
      clientId: conv.client_id,
      clientName: conv.client_name,
      preset: conv.preset,
      presetLabel: conv.preset_label,
      windowDays: prev?.windowDays ?? 30,
      prompt: prev?.prompt ?? `Seguimiento sobre ${conv.client_name}`,
      credentialId: prev?.credentialId ?? "",
      provider: conv.provider,
      modelId: conv.model_id,
      usageLabel: prev?.usageLabel ?? `Chat guardado · ${conv.provider}`,
    }));
    setTurns(conv.messages.map((m) => ({ ...m, status: "done" })));
    setHistoryOpen(false);
  };

  const handleDeleteChat = async (id: string) => {
    setSavedChats((prev) => prev.filter((c) => c.id !== id));
    if (conversationId === id) setConversationId(null);
    await fetch(`/api/ai/conversations?id=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => {});
  };

  const handleSaveLatestNote = async (turn: AgentTurn) => {
    if (!session || !turn.content.trim()) return;
    const dateTag = new Date().toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });
    const noteBody = `[IA · ${session.presetLabel} · ${dateTag}]\n${turn.content}`;
    const targetSection = session.preset === "pauta_diagnostico" ? "marketing" : "summary";
    const ok = await addDirectClientNote(session.clientId, noteBody, targetSection, false);
    if (ok) setSavedId(turn.id);
  };

  const activeProvider: AiProviderId =
    session?.provider === "openrouter" ? "openrouter" : "gemini";
  const modelOptions = Array.from(
    new Set([selectedModel, ...AI_PROVIDER_DEFAULTS[activeProvider].models]),
  );
  const lastAssistant = [...turns].reverse().find((t) => t.role === "assistant" && t.content);

  return (
    <FluidDrawer
      open={open}
      onClose={() => {
        stopStream();
        setOpen(false);
      }}
      ariaLabel="Asistente IA en vivo"
      closeAriaLabel="Cerrar asistente IA"
      maxWidthClassName="sm:max-w-[42rem]"
      zIndexClassName="z-[96]"
      panelClassName="ui-modal-surface !p-0 border-[var(--border-subtle)] flex flex-col"
    >
      {/* Header agéntico con logo del proveedor, selector de modelo e historial */}
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3 shrink-0">
        <div className="min-w-0 flex items-center gap-2.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
            <AiProviderLogo provider={activeProvider} className={`size-5 ${busy ? "animate-pulse" : ""}`} />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-extrabold text-[var(--text-primary)]">
              {session ? `${session.clientName} · ${session.presetLabel}` : "Asistente IA"}
            </h2>
            <p className="truncate text-[10.5px] text-[var(--text-muted)]">
              {session?.usageLabel ?? "Streaming en tiempo real"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <select
            aria-label="Modelo de IA"
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value)}
            className="h-8 max-w-[165px] cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 text-[11px] font-bold text-[var(--text-primary)] focus:border-[var(--ui-accent)] focus:outline-none"
          >
            {modelOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              const next = !historyOpen;
              setHistoryOpen(next);
              if (next) void loadConversations();
            }}
            className={`inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-[11px] font-bold transition-colors ${
              historyOpen
                ? "border-[var(--ui-accent)] bg-[var(--ui-accent-soft)]/50 text-[var(--ui-accent-ink)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            <History className="size-3" />
            <span className="hidden sm:inline">Chats</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopStream();
              setOpen(false);
              if (session) openAiPromptDrawer({ scope: "client", clientId: session.clientId });
            }}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="size-3" />
            <span className="hidden sm:inline">Prompts</span>
          </button>

          <button
            type="button"
            onClick={() => {
              stopStream();
              setOpen(false);
            }}
            aria-label="Cerrar"
            className="grid size-8 cursor-pointer place-items-center rounded-lg border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="size-4" />
          </button>
        </div>
      </header>

      {historyOpen ? (
        <AiConversationsHistoryPopover
          conversations={savedChats}
          activeId={conversationId}
          onSelect={handleSelectSavedChat}
          onDelete={(id) => void handleDeleteChat(id)}
          onClose={() => setHistoryOpen(false)}
        />
      ) : null}

      {/* Transcript */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3">
          <button
            type="button"
            onClick={() => setBranchesExpanded((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-[11px] font-bold text-[var(--text-secondary)]"
          >
            <span className="inline-flex items-center gap-1.5">
              <GitFork className="size-3.5 text-[var(--ui-accent-ink)]" />
              {busy ? "Evaluando 3 enfoques sobre el contexto…" : "Enfoque seleccionado: Plan ejecutable"}
            </span>
            {branchesExpanded ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>
          {branchesExpanded || busy ? (
            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {DEFAULT_BRANCHES.map((branch, idx) => {
                const chosen = idx === 2 && !busy;
                return (
                  <div
                    key={branch.id}
                    className={`rounded-xl border p-2.5 transition-colors ${
                      chosen
                        ? "border-[var(--ui-accent)] bg-[var(--ui-accent-soft)]/50"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                    }`}
                  >
                    <p className="text-[11px] font-bold text-[var(--text-primary)]">{branch.title}</p>
                    <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">{branch.note}</p>
                    <div className="mt-2 flex items-center gap-1.5">
                      <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--border-subtle)]">
                        <div
                          className="h-full rounded-full bg-[var(--ui-accent)] transition-all duration-500"
                          style={{ width: `${busy ? Math.max(20, branch.score - 25) : branch.score}%` }}
                        />
                      </div>
                      <span className="font-mono text-[9.5px] text-[var(--text-muted)] tabular-nums">
                        {branch.score}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>

        {turns.map((turn) =>
          turn.role === "user" ? (
            <div
              key={turn.id}
              className="ml-auto max-w-[85%] rounded-2xl rounded-br-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]"
            >
              {turn.content}
            </div>
          ) : (
            <div key={turn.id} className="space-y-2.5">
              {showThinking && turn.thinking ? (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 px-3 py-2">
                  <p className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    <Brain className={`size-3 text-[var(--ui-accent-ink)] ${turn.status === "choosing" ? "animate-pulse" : ""}`} />
                    {turn.status === "choosing" ? "Razonando…" : "Razonamiento"}
                  </p>
                  <p className="max-h-28 overflow-y-auto whitespace-pre-wrap text-[10.5px] italic leading-relaxed text-[var(--text-muted)]">
                    {turn.thinking}
                  </p>
                </div>
              ) : null}

              {turn.error ? (
                <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-semibold text-rose-500">
                  {turn.error}
                </p>
              ) : (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                  <AiMarkdownView
                    content={
                      turn.content ||
                      (turn.status === "branching" || turn.status === "choosing"
                        ? "Preparando análisis…"
                        : "")
                    }
                    streaming={
                      turn.status === "branching" ||
                      turn.status === "choosing" ||
                      turn.status === "answering"
                    }
                  />

                  {turn.content && turn.status === "done" ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                      <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        <AiProviderLogo provider={activeProvider} className="size-3" />
                        {turn.displayLabel}
                        {turn.latencyMs ? ` · ${(turn.latencyMs / 1000).toFixed(1)}s` : ""}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            const ok = await copyTextToClipboard(turn.content);
                            if (ok) {
                              setCopiedId(turn.id);
                              window.setTimeout(() => setCopiedId(null), 1800);
                            }
                          }}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          {copiedId === turn.id ? <Check className="size-3 text-emerald-500" /> : <Copy className="size-3" />}
                          {copiedId === turn.id ? "Copiado" : "Copiar"}
                        </button>
                        <button
                          type="button"
                          disabled={savedId === turn.id}
                          onClick={() => void handleSaveLatestNote(turn)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-65"
                        >
                          {savedId === turn.id ? <Check className="size-3 text-emerald-500" /> : <BookmarkPlus className="size-3" />}
                          {savedId === turn.id ? "Guardada" : "Guardar nota"}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          ),
        )}
      </div>

      {/* Footer MetalPromptBar */}
      <footer className="border-t border-[var(--border-subtle)] px-4 py-3 shrink-0">
        <MetalPromptBar
          placeholder="Pedí un ajuste, más detalle o un ángulo distinto…"
          busy={busy}
          onSubmit={handleFollowUp}
          onStop={stopStream}
          chips={[
            {
              id: "thinking",
              label: "Razonamiento",
              active: showThinking,
              icon: <Brain className="size-3" />,
            },
            ...(lastAssistant
              ? [
                  {
                    id: "save",
                    label: savedId === lastAssistant.id ? "Guardada" : "Guardar nota",
                    active: savedId === lastAssistant.id,
                    icon: <BookmarkPlus className="size-3" />,
                  },
                ]
              : []),
            {
              id: "prompts",
              label: "Prompts",
              icon: <ArrowLeft className="size-3" />,
            },
          ]}
          onChipClick={(id) => {
            if (id === "thinking") setShowThinking((v) => !v);
            else if (id === "save" && lastAssistant) void handleSaveLatestNote(lastAssistant);
            else if (id === "prompts") {
              stopStream();
              setOpen(false);
              if (session) openAiPromptDrawer({ scope: "client", clientId: session.clientId });
            }
          }}
        />
      </footer>
    </FluidDrawer>
  );
}
