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
  Sparkles,
  X,
} from "lucide-react";
import { FluidDrawer } from "@/components/ui/FluidDrawer";
import { AiMarkdownView } from "@/components/ui/AiMarkdownView";
import { MetalPromptBar } from "@/components/ui/metal-prompt-bar";
import {
  AI_AGENT_OPEN_EVENT,
  openAiPromptDrawer,
  type OpenAiAgentDrawerDetail,
} from "@/lib/ai/aiDrawerEvents";
import { copyTextToClipboard } from "@/lib/ai/useClientAiContext";
import { useAppStore } from "@/lib/store";

type AgentStatus = "idle" | "branching" | "choosing" | "answering" | "done" | "error";

interface AgentTurn {
  id: string;
  role: "user" | "assistant";
  displayLabel: string;
  content: string;
  thinking?: string;
  latencyMs?: number | null;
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
  const [turns, setTurns] = useState<AgentTurn[]>([]);
  const [showThinking, setShowThinking] = useState(true);
  const [branchesExpanded, setBranchesExpanded] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const busy = turns.some(
    (t) => t.role === "assistant" && (t.status === "branching" || t.status === "choosing" || t.status === "answering"),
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
    async (detail: OpenAiAgentDrawerDetail, promptToSend: string, userLabel: string, isInitial: boolean) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const assistantId = `a-${Date.now()}`;
      const newAssistant: AgentTurn = {
        id: assistantId,
        role: "assistant",
        displayLabel: detail.modelId,
        content: "",
        thinking: "",
        status: "branching",
      };

      setTurns((prev) => {
        const base = isInitial ? [] : prev;
        if (isInitial) return [newAssistant];
        return [
          ...base,
          {
            id: `u-${Date.now()}`,
            role: "user",
            displayLabel: "Vos",
            content: userLabel,
            status: "done",
          },
          newAssistant,
        ];
      });

      try {
        const res = await fetch("/api/ai/generate/stream", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            credentialId: detail.credentialId,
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
                setTurns((prev) =>
                  prev.map((t) =>
                    t.id === assistantId
                      ? { ...t, displayLabel: payload.modelId!, status: "choosing" }
                      : t,
                  ),
                );
              } else if (currentEvent === "thinking" && payload.delta) {
                setTurns((prev) =>
                  prev.map((t) =>
                    t.id === assistantId
                      ? { ...t, thinking: (t.thinking ?? "") + payload.delta, status: "choosing" }
                      : t,
                  ),
                );
              } else if (currentEvent === "text" && payload.delta) {
                setTurns((prev) =>
                  prev.map((t) =>
                    t.id === assistantId
                      ? { ...t, content: t.content + payload.delta, status: "answering" }
                      : t,
                  ),
                );
              } else if (currentEvent === "done") {
                setTurns((prev) =>
                  prev.map((t) =>
                    t.id === assistantId
                      ? { ...t, latencyMs: payload.latencyMs ?? null, status: "done" }
                      : t,
                  ),
                );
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
    [],
  );

  useEffect(() => {
    const onOpen = (ev: Event) => {
      const detail = (ev as CustomEvent<OpenAiAgentDrawerDetail>).detail;
      if (!detail?.prompt) return;
      setSession(detail);
      setOpen(true);
      setSavedId(null);
      setCopiedId(null);
      void runStream(detail, detail.prompt, detail.presetLabel, true);
    };
    window.addEventListener(AI_AGENT_OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener(AI_AGENT_OPEN_EVENT, onOpen);
      abortRef.current?.abort();
    };
  }, [runStream]);

  // Auto-scroll suave mientras llega texto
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
    void runStream(session, composed, question, false);
  };

  const handleSaveLatestNote = async (turn: AgentTurn) => {
    if (!session || !turn.content.trim()) return;
    const dateTag = new Date().toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" });
    const noteBody = `[IA · ${session.presetLabel} · ${dateTag}]\n${turn.content}`;
    const targetSection = session.preset === "pauta_diagnostico" ? "marketing" : "summary";
    const ok = await addDirectClientNote(session.clientId, noteBody, targetSection, false);
    if (ok) setSavedId(turn.id);
  };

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
      {/* Header agéntico */}
      <header className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3.5 shrink-0">
        <div className="min-w-0 flex items-center gap-2.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--ui-accent-ink)]">
            <Sparkles className={`size-4 ${busy ? "animate-pulse" : ""}`} />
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
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              stopStream();
              setOpen(false);
              if (session) {
                openAiPromptDrawer({ scope: "client", clientId: session.clientId });
              }
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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

      {/* Transcript con enfoque Branching Reasoning */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
        {/* Mini deck de enfoques estilo Branching Reasoning */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3">
          <button
            type="button"
            onClick={() => setBranchesExpanded((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 text-left text-[11px] font-bold text-[var(--text-secondary)]"
          >
            <span className="inline-flex items-center gap-1.5">
              <GitFork className="size-3.5 text-[var(--ui-accent-ink)]" />
              {busy
                ? "Evaluando 3 enfoques sobre el contexto…"
                : "Enfoque seleccionado: Plan ejecutable"}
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
                    <p className="text-[11px] font-bold text-[var(--text-primary)]">
                      {branch.title}
                    </p>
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

        {/* Turnos */}
        {turns.map((turn) =>
          turn.role === "user" ? (
            <div key={turn.id} className="ml-auto max-w-[85%] rounded-2xl rounded-br-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-xs text-[var(--text-primary)]">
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
                    content={turn.content || (turn.status === "branching" || turn.status === "choosing" ? "Preparando análisis…" : "")}
                    streaming={turn.status === "branching" || turn.status === "choosing" || turn.status === "answering"}
                  />

                  {turn.content && turn.status === "done" ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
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
