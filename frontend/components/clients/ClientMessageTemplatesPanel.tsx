"use client";

import React, { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  HelpCircle,
  MessageSquareText,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  ClientMessageTemplate,
  ClientMessageTemplateFaq,
  MESSAGE_TEMPLATE_CHANNELS,
  MessageTemplateChannel,
} from "@/lib/types";

function makeId(prefix: string): string {
  return `${prefix}_${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)}`;
}

const CHANNEL_STYLE: Record<MessageTemplateChannel, { bg: string; fg: string }> = {
  "WhatsApp + IG DM": { bg: "#DCFCE7", fg: "#14532D" },
  WhatsApp: { bg: "#DCFCE7", fg: "#14532D" },
  "IG DM": { bg: "var(--ui-accent-soft)", fg: "var(--ui-accent-ink)" },
  Email: { bg: "#DBEAFE", fg: "#1E3A8A" },
  Checkout: { bg: "#FEF3C7", fg: "#92400E" },
  Web: { bg: "#E5DEFF", fg: "#4C1D95" },
};

function isChatChannel(ch: MessageTemplateChannel): boolean {
  return ch === "WhatsApp + IG DM" || ch === "WhatsApp" || ch === "IG DM";
}

function extractVariables(text: string): string[] {
  const matches = text.match(/\{\{[^}]+\}\}/g) ?? [];
  return Array.from(new Set(matches));
}

function renderWithHighlightedVars(text: string): React.ReactNode {
  const parts = text.split(/(\{\{[^}]+\}\})/g);
  return parts.map((part, i) =>
    /^\{\{[^}]+\}\}$/.test(part) ? (
      <span
        key={i}
        className="rounded px-1 py-0.5 font-mono text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300"
      >
        {part}
      </span>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

/** Mini vista previa estilo WhatsApp / IG DM para plantillas de anuncios con saludo + FAQs. */
function ChatTemplatePreview({
  clientName,
  body,
  faqs,
}: {
  clientName: string;
  body: string;
  faqs: ClientMessageTemplateFaq[];
}) {
  const cleanBody = body.replace(/\{\{user_first_name\}\}/gi, "Ian");
  const validFaqs = faqs.filter((f) => f.question.trim());

  return (
    <div
      className="keep-light rounded-2xl border border-black/15 overflow-hidden shadow-xs max-w-[300px] w-full"
      style={{ backgroundColor: "#EFEAE2", color: "#111B21" }}
    >
      {/* Header estilo WhatsApp Business */}
      <div
        className="px-3 py-2 border-b border-black/10 flex items-center gap-2"
        style={{ backgroundColor: "#FFFFFF", color: "#111B21" }}
      >
        <span
          className="w-7 h-7 rounded-full text-xs font-extrabold flex items-center justify-center shrink-0"
          style={{ backgroundColor: "#E11D48", color: "#FFFFFF" }}
        >
          {(clientName || "C").slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="text-xs font-bold leading-tight truncate" style={{ color: "#111B21" }}>
            {clientName || "Cliente"}
          </p>
          <p className="text-[10px]" style={{ color: "#667781" }}>
            Cuenta de empresa
          </p>
        </div>
      </div>

      {/* Cuerpo del chat */}
      <div className="p-3 space-y-2.5">
        <div
          className="rounded-xl rounded-tl-xs p-2.5 shadow-2xs space-y-1.5"
          style={{ backgroundColor: "#FFFFFF", color: "#111B21" }}
        >
          <div className="rounded-lg px-2.5 py-1.5" style={{ backgroundColor: "#F0F2F5" }}>
            <p className="text-[10px] font-bold" style={{ color: "#111B21" }}>
              Anuncio
            </p>
            <p className="text-[9px]" style={{ color: "#667781" }}>
              Ver detalles
            </p>
          </div>
          <p
            className="text-[11px] leading-snug whitespace-pre-wrap break-words"
            style={{ color: "#111B21" }}
          >
            {cleanBody || "Escribí el saludo automático..."}
          </p>
          <p className="text-[9px] text-right" style={{ color: "#667781" }}>
            Saludo automático
          </p>
        </div>

        {validFaqs.length > 0 && (
          <div
            className="rounded-2xl border border-black/10 divide-y divide-black/10 overflow-hidden shadow-2xs"
            style={{ backgroundColor: "#FFFFFF", color: "#111B21" }}
          >
            {validFaqs.map((faq) => (
              <div
                key={faq.id}
                className="px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                style={{ color: "#111B21" }}
              >
                <span className="leading-snug">{faq.question}</span>
                <Send className="w-3.5 h-3.5 shrink-0" style={{ color: "#00A884" }} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface ClientMessageTemplatesPanelProps {
  templates: ClientMessageTemplate[];
  onChange: (next: ClientMessageTemplate[]) => void;
  clientName?: string;
  campaignSuggestions?: string[];
  /** Si está en true, permite abrir/editar directamente; en modo lectura igual se puede crear/copiar */
  isEditing?: boolean;
}

/**
 * Sección dedicada a Plantillas de Mensajes orientadas a Campañas y Eventos:
 * - Saludo automático con variables (`{{user_first_name}}`), canal y campaña/evento.
 * - Preguntas frecuentes (FAQs / Icebreakers con contador de 80 caracteres estilo Meta Ads)
 *   + respuesta automática opcional por pregunta.
 * - Vista previa estilo WhatsApp / IG DM y copiado en 1 clic por campo o completo.
 */
export function ClientMessageTemplatesPanel({
  templates,
  onChange,
  clientName = "Cliente",
  campaignSuggestions = [],
}: ClientMessageTemplatesPanelProps) {
  const [filterChannel, setFilterChannel] = useState<string>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Campos del editor
  const [name, setName] = useState("");
  const [channel, setChannel] = useState<MessageTemplateChannel>("WhatsApp + IG DM");
  const [campaignOrEvent, setCampaignOrEvent] = useState("");
  const [trigger, setTrigger] = useState("Clic en anuncio");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [faqs, setFaqs] = useState<ClientMessageTemplateFaq[]>([]);

  // Estados de UI en lectura
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [previewOpenIds, setPreviewOpenIds] = useState<Record<string, boolean>>({});

  const copyText = (key: string, text: string) => {
    if (!text) return;
    void navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1500);
  };

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setChannel("WhatsApp + IG DM");
    setCampaignOrEvent("");
    setTrigger("Clic en anuncio");
    setSubject("");
    setBody("");
    setFaqs([]);
    setFormOpen(false);
  };

  const startNew = () => {
    setEditingId(null);
    setName("");
    setChannel("WhatsApp + IG DM");
    setCampaignOrEvent("");
    setTrigger("Clic en anuncio");
    setSubject("");
    setBody("");
    setFaqs([{ id: makeId("faq"), question: "", autoReply: "" }]);
    setFormOpen(true);
  };

  const startEdit = (tpl: ClientMessageTemplate) => {
    setEditingId(tpl.id);
    setName(tpl.name);
    setChannel(tpl.channel);
    setCampaignOrEvent(tpl.campaignOrEvent ?? "");
    setTrigger(tpl.trigger);
    setSubject(tpl.subject ?? "");
    setBody(tpl.body);
    setFaqs(
      tpl.faqs && tpl.faqs.length > 0
        ? tpl.faqs.map((f) => ({ ...f }))
        : []
    );
    setFormOpen(true);
  };

  const handleAddFaqRow = () => {
    setFaqs((prev) => [...prev, { id: makeId("faq"), question: "", autoReply: "" }]);
  };

  const handleUpdateFaq = (
    id: string,
    patch: Partial<Pick<ClientMessageTemplateFaq, "question" | "autoReply">>
  ) => {
    setFaqs((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  const handleRemoveFaq = (id: string) => {
    setFaqs((prev) => prev.filter((f) => f.id !== id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !body.trim()) return;

    const cleanFaqs = faqs
      .map((f) => ({
        id: f.id,
        question: f.question.trim(),
        autoReply: f.autoReply?.trim() || undefined,
      }))
      .filter((f) => f.question.length > 0);

    const vars = extractVariables(
      [subject, body, ...cleanFaqs.map((f) => f.autoReply ?? "")].join(" ")
    );

    if (editingId) {
      onChange(
        templates.map((t) =>
          t.id === editingId
            ? {
                ...t,
                name: name.trim(),
                channel,
                campaignOrEvent: campaignOrEvent.trim() || undefined,
                trigger: trigger.trim() || "Manual",
                subject: channel === "Email" && subject.trim() ? subject.trim() : undefined,
                body: body.trim(),
                faqs: cleanFaqs.length > 0 ? cleanFaqs : undefined,
                variables: vars,
              }
            : t
        )
      );
    } else {
      const next: ClientMessageTemplate = {
        id: makeId("tpl"),
        name: name.trim(),
        channel,
        campaignOrEvent: campaignOrEvent.trim() || undefined,
        trigger: trigger.trim() || "Manual",
        subject: channel === "Email" && subject.trim() ? subject.trim() : undefined,
        body: body.trim(),
        faqs: cleanFaqs.length > 0 ? cleanFaqs : undefined,
        variables: vars,
        active: true,
      };
      onChange([next, ...templates]);
    }
    resetForm();
  };

  const formatFullCopy = (tpl: ClientMessageTemplate): string => {
    const lines: string[] = [];
    if (tpl.subject) lines.push(`Asunto: ${tpl.subject}`, "");
    lines.push(tpl.body);
    if (tpl.faqs && tpl.faqs.length > 0) {
      lines.push("", "--- Preguntas frecuentes ---");
      tpl.faqs.forEach((f, idx) => {
        lines.push(`${idx + 1}. ${f.question}`);
        if (f.autoReply) lines.push(`   Respuesta: ${f.autoReply}`);
      });
    }
    return lines.join("\n");
  };

  const visibleTemplates = useMemo(
    () =>
      filterChannel === "all"
        ? templates
        : templates.filter((t) => t.channel === filterChannel),
    [templates, filterChannel]
  );

  return (
    <div className="space-y-4">
      {/* Cabecera + Filtros por canal + Botón nueva plantilla */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilterChannel("all")}
            className={`rounded-full px-3 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
              filterChannel === "all"
                ? "bg-[var(--accent-primary)] text-white"
                : "bg-[var(--bg-canvas)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:text-[var(--text-primary)]"
            }`}
          >
            Todas ({templates.length})
          </button>
          {MESSAGE_TEMPLATE_CHANNELS.map((ch) => {
            const count = templates.filter((t) => t.channel === ch).length;
            if (count === 0) return null;
            const active = filterChannel === ch;
            return (
              <button
                key={ch}
                type="button"
                onClick={() => setFilterChannel(ch)}
                className={`rounded-full px-3 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                  active
                    ? "bg-[var(--accent-primary)] text-white"
                    : "bg-[var(--bg-canvas)] text-[var(--text-secondary)] border border-[var(--border-subtle)] hover:text-[var(--text-primary)]"
                }`}
              >
                {ch} ({count})
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => (formOpen ? resetForm() : startNew())}
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary)] text-white px-3.5 py-1.5 text-xs font-bold hover:opacity-90 cursor-pointer"
        >
          {formOpen ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
          <span>{formOpen ? "Cerrar editor" : "Nueva plantilla"}</span>
        </button>
      </div>

      {/* Formulario crear / editar plantilla */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="rounded-[22px] border border-[var(--accent-primary)]/40 bg-[var(--bg-canvas)] p-4 md:p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-primary)] inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              {editingId ? "Editar plantilla de campaña / evento" : "Nueva plantilla de campaña / evento"}
            </h3>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className={`${isChatChannel(channel) ? "lg:col-span-8" : "lg:col-span-12"} space-y-3`}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--text-muted)] mb-1">
                    Nombre de la plantilla *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ej. Anuncio 20% OFF + 3 cuotas"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--text-muted)] mb-1">
                    Canal
                  </label>
                  <select
                    value={channel}
                    onChange={(e) => setChannel(e.target.value as MessageTemplateChannel)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-bold text-[var(--text-primary)]"
                  >
                    {MESSAGE_TEMPLATE_CHANNELS.map((ch) => (
                      <option key={ch} value={ch}>
                        {ch}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--text-muted)] mb-1">
                    Campaña o Evento (opcional)
                  </label>
                  <input
                    type="text"
                    list="dossier-campaign-suggestions"
                    value={campaignOrEvent}
                    onChange={(e) => setCampaignOrEvent(e.target.value)}
                    placeholder="Ej. Hot Sale, Lanzamiento Invierno, Cyber Monday"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                  {campaignSuggestions.length > 0 && (
                    <datalist id="dossier-campaign-suggestions">
                      {campaignSuggestions.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  )}
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--text-muted)] mb-1">
                    Disparador / Momento
                  </label>
                  <input
                    type="text"
                    value={trigger}
                    onChange={(e) => setTrigger(e.target.value)}
                    placeholder="Ej. Clic en anuncio, Carrito abandonado, Consulta inicial"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>

              {channel === "Email" && (
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[var(--text-muted)] mb-1">
                    Asunto del email
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Ej. {{user_first_name}}, tenés 20% OFF en tu próxima compra"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  />
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] font-bold uppercase text-[var(--text-muted)]">
                    Saludo / Cuerpo del mensaje *
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setBody((prev) =>
                        prev ? `${prev} {{user_first_name}}` : "Hola {{user_first_name}}, "
                      )
                    }
                    className="text-[10px] font-mono font-bold text-[var(--accent-primary)] hover:underline cursor-pointer"
                  >
                    + Insertar {"{{user_first_name}}"}
                  </button>
                </div>
                <textarea
                  rows={5}
                  required
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Hola {{user_first_name}}, Gracias por tu interés..."
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] leading-relaxed"
                />
              </div>

              {/* Preguntas frecuentes (FAQs / Icebreakers) */}
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1">
                    <HelpCircle className="w-3.5 h-3.5" /> Preguntas frecuentes y respuestas automáticas
                  </label>
                  <button
                    type="button"
                    onClick={handleAddFaqRow}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Agregar pregunta
                  </button>
                </div>

                {faqs.map((faq, idx) => {
                  const len = faq.question.length;
                  const overLimit = len > 80;
                  return (
                    <div
                      key={faq.id}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-extrabold uppercase text-[var(--text-muted)]">
                          Pregunta #{idx + 1}
                        </span>
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono text-[10px] font-bold ${
                              overLimit ? "text-rose-500" : "text-[var(--text-muted)]"
                            }`}
                          >
                            {len}/80
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveFaq(faq.id)}
                            className="text-rose-500 hover:bg-rose-500/10 p-1 rounded cursor-pointer"
                            title="Quitar pregunta"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={faq.question}
                        onChange={(e) => handleUpdateFaq(faq.id, { question: e.target.value })}
                        placeholder="Ej. ¿Qué productos tienen disponibles?"
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                      />
                      <textarea
                        rows={2}
                        value={faq.autoReply ?? ""}
                        onChange={(e) => handleUpdateFaq(faq.id, { autoReply: e.target.value })}
                        placeholder="Respuesta automática (opcional — en Meta Ads se envía en Instagram DM)..."
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Vista previa en vivo para canales de chat */}
            {isChatChannel(channel) && (
              <div className="lg:col-span-4 flex flex-col items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Vista previa en vivo
                </span>
                <ChatTemplatePreview clientName={clientName} body={body} faqs={faqs} />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={resetForm}
              className="rounded-xl px-4 py-2 text-xs font-bold text-[var(--text-secondary)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[var(--accent-primary)] text-white px-4 py-2 text-xs font-bold hover:opacity-90 cursor-pointer"
            >
              {editingId ? "Guardar cambios" : "Guardar plantilla"}
            </button>
          </div>
        </form>
      )}

      {/* Listado limpio en modo lectura */}
      {visibleTemplates.length === 0 ? (
        <div className="rounded-[22px] border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center space-y-2">
          <MessageSquareText className="w-7 h-7 mx-auto text-[var(--text-muted)] opacity-60" />
          <p className="text-sm font-bold text-[var(--text-primary)]">
            Todavía no hay plantillas cargadas
          </p>
          <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
            Cargá saludos de anuncios Click-to-WhatsApp / IG DM con sus preguntas frecuentes,
            respuestas automáticas o emails de campaña para copiarlos en 1 clic.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visibleTemplates.map((tpl) => {
            const style = CHANNEL_STYLE[tpl.channel] ?? { bg: "#F2EFE9", fg: "#141413" };
            const showPreview = Boolean(previewOpenIds[tpl.id]);
            const canPreview = isChatChannel(tpl.channel);

            return (
              <article
                key={tpl.id}
                className={`rounded-[22px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 transition-opacity ${
                  tpl.active ? "" : "opacity-65"
                }`}
              >
                {/* Header de la tarjeta */}
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold"
                        style={{ backgroundColor: style.bg, color: style.fg }}
                      >
                        {tpl.channel}
                      </span>
                      {tpl.campaignOrEvent && (
                        <span className="rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--text-primary)]">
                          {tpl.campaignOrEvent}
                        </span>
                      )}
                      <span className="text-[11px] text-[var(--text-muted)]">
                        · {tpl.trigger}
                      </span>
                      {!tpl.active && (
                        <span className="rounded-full bg-rose-500/10 text-rose-600 px-2 py-0.5 text-[10px] font-bold">
                          Pausada
                        </span>
                      )}
                    </div>
                    <h3 className="font-editorial text-lg font-bold text-[var(--text-primary)]">
                      {tpl.name}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {canPreview && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewOpenIds((prev) => ({ ...prev, [tpl.id]: !prev[tpl.id] }))
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {showPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{showPreview ? "Ocultar vista" : "Vista chat"}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => copyText(`all:${tpl.id}`, formatFullCopy(tpl))}
                      className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] cursor-pointer"
                    >
                      {copiedKey === `all:${tpl.id}` ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" /> Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copiar todo
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(tpl)}
                      title="Editar plantilla"
                      className="p-1.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChange(
                          templates.map((t) =>
                            t.id === tpl.id ? { ...t, active: !t.active } : t
                          )
                        )
                      }
                      title={tpl.active ? "Pausar" : "Activar"}
                      className="p-1.5 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                    >
                      {tpl.active ? (
                        <PauseCircle className="w-3.5 h-3.5" />
                      ) : (
                        <PlayCircle className="w-3.5 h-3.5 text-emerald-500" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onChange(templates.filter((t) => t.id !== tpl.id))}
                      title="Eliminar plantilla"
                      className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Cuerpo + FAQs + Preview opcional */}
                <div className={`grid grid-cols-1 ${showPreview ? "lg:grid-cols-12" : ""} gap-4 items-start`}>
                  <div className={`${showPreview ? "lg:col-span-7" : ""} space-y-3`}>
                    {tpl.subject && (
                      <div className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-3.5 py-2 flex items-center justify-between gap-2">
                        <p className="text-xs text-[var(--text-primary)]">
                          <span className="font-bold text-[var(--text-muted)] mr-1.5">Asunto:</span>
                          {renderWithHighlightedVars(tpl.subject)}
                        </p>
                        <button
                          type="button"
                          onClick={() => copyText(`sub:${tpl.id}`, tpl.subject ?? "")}
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                        >
                          {copiedKey === `sub:${tpl.id}` ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    )}

                    {/* Saludo / Cuerpo */}
                    <div className="rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                          Saludo / Mensaje
                        </span>
                        <button
                          type="button"
                          onClick={() => copyText(`body:${tpl.id}`, tpl.body)}
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          {copiedKey === `body:${tpl.id}` ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-500" /> Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" /> Copiar texto
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-xs sm:text-sm text-[var(--text-primary)] whitespace-pre-wrap leading-relaxed">
                        {renderWithHighlightedVars(tpl.body)}
                      </p>
                    </div>

                    {/* Preguntas frecuentes */}
                    {tpl.faqs && tpl.faqs.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1">
                          <HelpCircle className="w-3.5 h-3.5" /> Preguntas frecuentes ({tpl.faqs.length})
                        </p>
                        <div className="space-y-2">
                          {tpl.faqs.map((faq, idx) => (
                            <div
                              key={faq.id}
                              className="rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 space-y-1.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-bold text-[var(--text-primary)]">
                                  <span className="font-mono text-[10px] text-[var(--text-muted)] mr-1.5">
                                    #{idx + 1}
                                  </span>
                                  {faq.question}
                                  <span className="ml-2 font-mono text-[10px] font-normal text-[var(--text-muted)]">
                                    {faq.question.length}/80
                                  </span>
                                </p>
                                <button
                                  type="button"
                                  onClick={() => copyText(`q:${faq.id}`, faq.question)}
                                  title="Copiar pregunta"
                                  className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                                >
                                  {copiedKey === `q:${faq.id}` ? (
                                    <Check className="w-3 h-3 text-emerald-500" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                </button>
                              </div>

                              {faq.autoReply && (
                                <div className="flex items-start justify-between gap-2 pl-3 border-l-2 border-[var(--accent-primary)]/40">
                                  <p className="text-xs text-[var(--text-secondary)] whitespace-pre-wrap leading-relaxed">
                                    {renderWithHighlightedVars(faq.autoReply)}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={() => copyText(`a:${faq.id}`, faq.autoReply ?? "")}
                                    title="Copiar respuesta automática"
                                    className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
                                  >
                                    {copiedKey === `a:${faq.id}` ? (
                                      <Check className="w-3 h-3 text-emerald-500" />
                                    ) : (
                                      <Copy className="w-3 h-3" />
                                    )}
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Vista previa chat colapsable */}
                  {showPreview && canPreview && (
                    <div className="lg:col-span-5 flex justify-center">
                      <ChatTemplatePreview
                        clientName={clientName}
                        body={tpl.body}
                        faqs={tpl.faqs ?? []}
                      />
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
