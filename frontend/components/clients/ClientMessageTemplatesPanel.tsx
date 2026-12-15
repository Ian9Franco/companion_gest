"use client";

import React, { useState } from "react";
import {
  Check,
  Copy,
  MessageSquareText,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Trash2,
} from "lucide-react";
import {
  ClientMessageTemplate,
  MESSAGE_TEMPLATE_CHANNELS,
  MessageTemplateChannel,
} from "@/lib/types";

function makeTplId() {
  return `tpl_${typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10)}`;
}

const CHANNEL_STYLE: Record<MessageTemplateChannel, { bg: string; fg: string }> = {
  Email: { bg: "#DBEAFE", fg: "#1E3A8A" },
  WhatsApp: { bg: "#DCFCE7", fg: "#14532D" },
  "IG DM": { bg: "#FCE7F3", fg: "#831843" },
  Checkout: { bg: "#FEF3C7", fg: "#92400E" },
  Web: { bg: "#E5DEFF", fg: "#4C1D95" },
};

interface ClientMessageTemplatesPanelProps {
  templates: ClientMessageTemplate[];
  onChange: (next: ClientMessageTemplate[]) => void;
}

/**
 * Plantillas de mensajes multicanal por cliente (Email, WhatsApp, IG DM, Checkout, Web)
 * con disparador, asunto, cuerpo, variables dinámicas y copia en 1 clic.
 */
export function ClientMessageTemplatesPanel({
  templates,
  onChange,
}: ClientMessageTemplatesPanelProps) {
  const [channelFilter, setChannelFilter] = useState<"all" | MessageTemplateChannel>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [channel, setChannel] = useState<MessageTemplateChannel>("WhatsApp");
  const [trigger, setTrigger] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [variablesText, setVariablesText] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const visible =
    channelFilter === "all"
      ? templates
      : templates.filter((t) => t.channel === channelFilter);

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setChannel("WhatsApp");
    setTrigger("");
    setSubject("");
    setBody("");
    setVariablesText("");
  };

  const startEdit = (tpl: ClientMessageTemplate) => {
    setEditingId(tpl.id);
    setName(tpl.name);
    setChannel(tpl.channel);
    setTrigger(tpl.trigger);
    setSubject(tpl.subject ?? "");
    setBody(tpl.body);
    setVariablesText(tpl.variables.join(", "));
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !body.trim()) return;
    const variables = variablesText
      .split(",")
      .map((v) => v.trim())
      .filter(Boolean);
    const payload = {
      name: name.trim(),
      channel,
      trigger: trigger.trim(),
      subject: subject.trim() || undefined,
      body: body.trim(),
      variables,
    };
    if (editingId) {
      onChange(templates.map((t) => (t.id === editingId ? { ...t, ...payload } : t)));
    } else {
      onChange([{ id: makeTplId(), ...payload, active: true }, ...templates]);
    }
    resetForm();
  };

  const copyBody = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600);
  };

  return (
    <div className="rounded-[24px] ui-panel p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-editorial text-lg font-bold text-[#141413] flex items-center gap-2">
            <MessageSquareText className="w-4 h-4 text-[#EC4899]" />
            Plantillas de Mensajes ({templates.filter((t) => t.active).length} activas)
          </h2>
          <p className="text-xs text-[#5C5A55]">
            Respuestas, secuencias y mensajes automatizados para Email, WhatsApp, IG DM, Checkout o Web.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] p-1">
          <button
            type="button"
            onClick={() => setChannelFilter("all")}
            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
              channelFilter === "all" ? "bg-[#141413] text-white" : "text-[#5C5A55]"
            }`}
          >
            Todos ({templates.length})
          </button>
          {MESSAGE_TEMPLATE_CHANNELS.map((ch) => (
            <button
              key={ch}
              type="button"
              onClick={() => setChannelFilter(ch)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                channelFilter === ch ? "bg-[#141413] text-white" : "text-[#5C5A55]"
              }`}
            >
              {ch}
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={handleAdd}
        className="rounded-2xl bg-[#FAF8F3] border border-[#E6E2D8] p-3.5 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end"
      >
        <div className="md:col-span-3">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Nombre
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ej. Carrito abandonado 1h"
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs"
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Canal
          </label>
          <select
            value={channel}
            onChange={(e) => setChannel(e.target.value as MessageTemplateChannel)}
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs font-semibold"
          >
            {MESSAGE_TEMPLATE_CHANNELS.map((ch) => (
              <option key={ch} value={ch}>
                {ch}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Disparador
          </label>
          <input
            type="text"
            value={trigger}
            onChange={(e) => setTrigger(e.target.value)}
            placeholder="Ej. 1 hora sin finalizar compra"
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs"
          />
        </div>
        <div className="md:col-span-4">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Asunto (opcional / Email)
          </label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Ej. ¡Tu pedido te está esperando!"
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs"
          />
        </div>
        <div className="md:col-span-12">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Cuerpo del mensaje
          </label>
          <textarea
            rows={3}
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Hola {{nombre}}, vimos que dejaste productos en tu carrito..."
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-3 py-2 text-xs"
          />
        </div>
        <div className="md:col-span-9">
          <label className="block text-[10px] font-bold uppercase text-[#5C5A55] mb-1">
            Variables (separadas por coma)
          </label>
          <input
            type="text"
            value={variablesText}
            onChange={(e) => setVariablesText(e.target.value)}
            placeholder="Ej. {{nombre}}, {{link_carrito}}, {{cupon}}"
            className="w-full rounded-xl bg-white border border-[#E6E2D8] px-2.5 py-2 text-xs font-mono"
          />
        </div>
        <div className="md:col-span-3 flex gap-1.5">
          <button
            type="submit"
            className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-[#141413] text-white py-2 text-xs font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> {editingId ? "Guardar cambios" : "Agregar plantilla"}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-xl border border-[#E6E2D8] bg-white px-2.5 py-2 text-xs font-bold text-[#5C5A55] cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
      </form>

      {visible.length === 0 ? (
        <p className="text-xs text-[#9A968E] text-center py-4">
          No hay plantillas cargadas en este filtro.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {visible.map((tpl) => {
            const style = CHANNEL_STYLE[tpl.channel] ?? CHANNEL_STYLE.Web;
            return (
              <div
                key={tpl.id}
                className={`rounded-2xl border p-3.5 space-y-2 transition-opacity ${
                  tpl.active
                    ? "bg-white border-[#E6E2D8]"
                    : "bg-[#FAF8F3] border-[#E6E2D8]/70 opacity-65"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-extrabold text-[#141413]">
                        {tpl.name}
                      </span>
                      <span
                        className="keep-light rounded-full px-2 py-0.2 text-[10px] font-bold"
                        style={{ backgroundColor: style.bg, color: style.fg }}
                      >
                        {tpl.channel}
                      </span>
                      {!tpl.active && (
                        <span className="rounded-full bg-[#F2EFE9] text-[#5C5A55] px-2 py-0.2 text-[10px] font-bold">
                          Inactiva
                        </span>
                      )}
                    </div>
                    {tpl.trigger && (
                      <p className="text-[10.5px] text-[#5C5A55] mt-0.5">
                        <strong>Disparador:</strong> {tpl.trigger}
                      </p>
                    )}
                    {tpl.subject && (
                      <p className="text-[10.5px] text-[#5C5A55]">
                        <strong>Asunto:</strong> {tpl.subject}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => copyBody(tpl.id, tpl.body)}
                      title="Copiar cuerpo"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E6E2D8] bg-[#FAF8F3] hover:border-[#141413] px-2 py-1 text-[10px] font-bold cursor-pointer"
                    >
                      {copiedId === tpl.id ? (
                        <>
                          <Check className="w-3 h-3 text-[#22C55E]" /> Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" /> Copiar
                        </>
                      )}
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
                      title={tpl.active ? "Desactivar plantilla" : "Activar plantilla"}
                      className="p-1 text-[#5C5A55] hover:text-[#141413] cursor-pointer"
                    >
                      {tpl.active ? (
                        <PauseCircle className="w-3.5 h-3.5" />
                      ) : (
                        <PlayCircle className="w-3.5 h-3.5 text-[#22C55E]" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(tpl)}
                      title="Editar plantilla"
                      className="p-1 text-[#5C5A55] hover:text-[#141413] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingId === tpl.id) resetForm();
                        onChange(templates.filter((t) => t.id !== tpl.id));
                      }}
                      title="Eliminar plantilla"
                      className="p-1 text-[#9A968E] hover:text-[#EF4444] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="rounded-xl bg-[#FAF8F3] border border-[#E6E2D8]/80 p-2.5 text-[11px] text-[#141413] whitespace-pre-wrap">
                  {tpl.body}
                </p>

                {tpl.variables.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {tpl.variables.map((v) => (
                      <span
                        key={v}
                        className="rounded-md bg-[#FAF8F3] border border-[#E6E2D8] px-1.5 py-0.5 text-[10px] font-mono text-[#5C5A55]"
                      >
                        {v}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
