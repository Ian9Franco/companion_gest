"use client";

import { trackButtonEdge } from "@/lib/trackButtonEdge";
import React, { useState } from "react";
import { BookmarkPlus, CheckCheck, Reply, Video } from "lucide-react";
import { Client, TaskItem, TeamMember, TeamMessage } from "@/lib/types";
import { formatMessagePreview, isEmojiOnly, parseChatMedia } from "@/lib/chatMedia";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import { ChatMessageBody } from "./ChatMessageBody";

interface ChatMessageCardProps {
  msg: TeamMessage;
  isOwn: boolean;
  showAuthorHeader: boolean;
  showAvatar: boolean;
  isGroupedWithPrev: boolean;
  isGroupedWithNext: boolean;
  author?: TeamMember;
  replyTo?: TeamMessage;
  replyAuthor?: TeamMember;
  linkedTask?: TaskItem;
  seenBy: TeamMember[];
  clients: Client[];
  defaultClientId: string;
  onReply: (msg: TeamMessage) => void;
  onJumpToMessage: (messageId: string) => void;
  onRetry: (messageId: string) => void;
  onSaveToClient: (messageId: string, clientId: string) => Promise<boolean>;
  onToast: (text: string) => void;
}

function formatFullTimestamp(iso?: string, fallback?: string): string {
  if (!iso) return fallback || "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fallback || "";
  return d.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Burbuja de chat estilo WhatsApp / Instagram DM:
 * - Mensajes propios alineados a la derecha con color de acento; recibidos a la izquierda con avatar al pie del bloque.
 * - Agrupación consecutiva del mismo autor para un flujo visual limpio.
 * - Acciones (Responder / Ficha) flotantes junto a la burbuja solo al hacer hover o foco.
 * - Soporte nativo para imágenes, GIFs, emojis grandes, citas interactivas y confirmación de lectura.
 */
export function ChatMessageCard({
  msg,
  isOwn,
  showAuthorHeader,
  showAvatar,
  isGroupedWithPrev,
  isGroupedWithNext,
  author,
  replyTo,
  replyAuthor,
  linkedTask,
  seenBy,
  clients,
  defaultClientId,
  onReply,
  onJumpToMessage,
  onRetry,
  onSaveToClient,
  onToast,
}: ChatMessageCardProps) {
  const [savingOpen, setSavingOpen] = useState(false);
  const [noteClientId, setNoteClientId] = useState(defaultClientId);
  const activeClients = clients.filter((c) => !c.archivedAt);

  const parsed = parseChatMedia(msg.content);
  const hasOnlyMedia = parsed.media.length > 0 && !parsed.text;
  const isFramelessEmoji =
    parsed.media.length === 0 &&
    isEmojiOnly(parsed.text) &&
    !replyTo &&
    !msg.replyToId &&
    !linkedTask &&
    !msg.isMeetingInvite;

  const bubbleRadius = isOwn
    ? `${isGroupedWithPrev ? "rounded-tr-md" : "rounded-tr-[20px]"} ${
        isGroupedWithNext ? "rounded-br-md" : "rounded-br-[5px]"
      } rounded-l-[20px]`
    : `${isGroupedWithPrev ? "rounded-tl-md" : "rounded-tl-[20px]"} ${
        isGroupedWithNext ? "rounded-bl-md" : "rounded-bl-[5px]"
      } rounded-r-[20px]`;

  const actionControls = (
    <div
      className={`chat-message-actions flex flex-wrap items-center gap-1 shrink-0 transition-opacity ${
        savingOpen
          ? "opacity-100"
          : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
      }`}
    >
      <button
        type="button"
        onClick={() => onReply(msg)}
        title="Responder mensaje"
        aria-label="Responder mensaje"
        className="keep-light w-7 h-7 rounded-full bg-white border border-[#E6E2D8] hover:border-[#141413] flex items-center justify-center text-[#5C5A55] hover:text-[#141413] cursor-pointer shadow-2xs transition-colors"
      >
        <Reply className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => {
          const preferred = activeClients.some((c) => c.id === defaultClientId)
            ? defaultClientId
            : (activeClients[0]?.id ?? "");
          setNoteClientId(preferred);
          setSavingOpen((o) => !o);
        }}
        title="Guardar en ficha de cliente"
        aria-label="Guardar en ficha de cliente"
        aria-expanded={savingOpen}
        className="keep-light w-7 h-7 rounded-full bg-white border border-[#E6E2D8] hover:border-[#141413] flex items-center justify-center text-[#5C5A55] hover:text-[#141413] cursor-pointer shadow-2xs transition-colors"
      >
        <BookmarkPlus className="w-3.5 h-3.5" />
      </button>
    </div>
  );

  return (
    <div
      id={`msg-${msg.id}`}
      className={`group flex flex-col ${isGroupedWithPrev ? "mt-1" : "mt-3"} ${
        isOwn ? "items-end" : "items-start"
      }`}
    >
      {/* Nombre del remitente solo en el primer mensaje de un bloque recibido */}
      {!isOwn && showAuthorHeader && (
        <div className="flex items-center gap-1.5 ml-10 mb-1">
          <span className="text-[11px] font-bold text-[#5C5A55]">
            {author?.name ?? "Equipo"}
          </span>
          {author?.isAgent && (
            <span className="keep-light rounded bg-[#E5DEFF] text-[#4C1D95] px-1.5 py-0.2 text-[9px] font-extrabold uppercase">
              IA
            </span>
          )}
        </div>
      )}

      <div
        className={`flex items-end gap-2 w-full ${
          isOwn ? "justify-end" : "justify-start"
        }`}
      >
        {/* Avatar al pie del último mensaje del bloque para mensajes recibidos */}
        {!isOwn && (
          <div className="w-8 shrink-0 flex justify-center">
            {showAvatar ? (
              <ProfileAvatar
                icon={author?.icon ?? "sparkles"}
                color={author?.color ?? "#FCE694"}
                avatarUrl={author?.avatarUrl}
                size="sm"
              />
            ) : null}
          </div>
        )}

        {/* Acciones flotantes a la izquierda para mensajes propios (estilo Instagram DM) */}
        {isOwn && <div className="self-center">{actionControls}</div>}

        {/* Burbuja principal */}
        <div
          className={`relative w-fit max-w-[82%] sm:max-w-[72%] min-w-0 transition-colors ${bubbleRadius} ${
            isFramelessEmoji
              ? "px-1 py-0.5 bg-transparent"
              : hasOnlyMedia && !replyTo && !msg.replyToId && !linkedTask && !msg.isMeetingInvite
              ? `${isOwn ? "chat-bubble-own" : "chat-bubble-other"} p-1.5`
              : `${isOwn ? "chat-bubble-own" : "chat-bubble-other"} px-3.5 py-2`
          }`}
        >
          {/* Cita del mensaje respondido */}
          {replyTo ? (
            <button
              type="button"
              onClick={() => onJumpToMessage(replyTo.id)}
              onPointerMove={trackButtonEdge}
              className={`ui-edge-light relative mb-1.5 w-full text-left rounded-xl px-2.5 py-1.5 text-[11px] transition-opacity hover:opacity-90 cursor-pointer ${
                isOwn ? "chat-bubble-own-quote" : "chat-bubble-other-quote"
              }`}
            >
              <span className="font-bold block text-[10px]">
                {replyAuthor?.name ?? "Equipo"}
              </span>
              <span className="line-clamp-1">
                {formatMessagePreview(replyTo.content, 90)}
              </span>
            </button>
          ) : msg.replyToId ? (
            <button
              type="button"
              onClick={() => onJumpToMessage(msg.replyToId!)}
              className={`mb-1.5 inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                isOwn ? "chat-bubble-own-quote" : "chat-bubble-other-quote"
              }`}
            >
              <Reply className="w-3 h-3" />
              <span>Ver mensaje respondido</span>
            </button>
          ) : null}

          <ChatMessageBody text={msg.content} isOwn={isOwn} onToast={onToast} />

          {linkedTask && (
            <div className="keep-light mt-2 inline-flex items-center gap-2 rounded-lg bg-white/95 border border-black/10 px-2.5 py-1 text-[11px] font-semibold text-[#141413]">
              <span className="w-2 h-2 rounded-full bg-[#3B82F6]" />
              <span>{linkedTask.title}</span>
            </div>
          )}

          {msg.isMeetingInvite && (
            <div className="mt-2">
              <a
                href="https://meet.google.com/new"
                target="_blank"
                rel="noreferrer"
                className="keep-light inline-flex items-center gap-1.5 rounded-lg bg-white text-[#141413] border border-black/10 px-3 py-1 text-[11px] font-bold hover:opacity-90"
              >
                <Video className="w-3 h-3" /> Abrir Google Meet
              </a>
            </div>
          )}

          {/* Hora + estado de envío al pie derecho de la burbuja */}
          <div
            className={`mt-1 flex items-center justify-end gap-1.5 text-[10px] tabular-nums ${
              isFramelessEmoji
                ? "text-[#9A968E]"
                : isOwn
                ? "chat-bubble-own-muted"
                : "chat-bubble-other-muted"
            }`}
          >
            {msg.sendState === "sending" && (
              <span className="font-semibold">Enviando…</span>
            )}
            {msg.sendState === "failed" && (
              <button
                type="button"
                onClick={() => onRetry(msg.id)}
                title={msg.sendError || "No se pudo enviar"}
                className="keep-light rounded-md bg-[#FAD4C0] px-1.5 py-0.5 text-[10px] font-bold text-[#4A1E05] cursor-pointer"
              >
                Reintentar
              </button>
            )}
            <span title={formatFullTimestamp(msg.createdAt, msg.timestamp)}>
              {msg.timestamp}
            </span>
            {isOwn && msg.sendState !== "sending" && msg.sendState !== "failed" && (
              <CheckCheck
                className={`w-3.5 h-3.5 ${
                  seenBy.length > 0 ? "text-[#38BDF8]" : "opacity-65"
                }`}
              />
            )}
          </div>

          {msg.sendState === "failed" && msg.sendError && (
            <p className="mt-1 text-[10px] font-semibold text-[#FCA5A5]">
              {msg.sendError}
            </p>
          )}
        </div>

        {/* Acciones flotantes a la derecha para mensajes recibidos */}
        {!isOwn && <div className="self-center">{actionControls}</div>}
      </div>

      {/* Selector inline para guardar el mensaje en la ficha del cliente */}
      {savingOpen && (
        <form
          className={`mt-1.5 flex flex-wrap items-center gap-1.5 rounded-xl bg-white border border-[#E6E2D8] p-2 shadow-xs ${
            isOwn ? "mr-0" : "ml-10"
          }`}
          onSubmit={async (event) => {
            event.preventDefault();
            const targetClientId = activeClients.some((c) => c.id === noteClientId)
              ? noteClientId
              : (activeClients[0]?.id ?? "");
            if (!targetClientId) {
              onToast("Primero creá un cliente activo para guardar esta nota.");
              setSavingOpen(false);
              return;
            }
            const ok = await onSaveToClient(msg.id, targetClientId);
            setSavingOpen(false);
            onToast(
              ok ? "Guardado en la ficha del cliente" : "No se pudo guardar en la ficha"
            );
          }}
        >
          <select
            value={noteClientId}
            onChange={(event) => setNoteClientId(event.target.value)}
            className="rounded-lg border border-[#E6E2D8] bg-[#FAF8F3] px-2 py-1 text-[11px]"
          >
            {activeClients.length === 0 && <option value="">Sin clientes activos</option>}
            {activeClients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={activeClients.length === 0}
            className="rounded-lg bg-[#141413] text-white px-2.5 py-1 text-[10px] font-bold cursor-pointer disabled:opacity-40"
          >
            Guardar
          </button>
          <button
            type="button"
            onClick={() => setSavingOpen(false)}
            className="rounded-lg border border-[#E6E2D8] px-2 py-1 text-[10px] font-bold text-[#5C5A55] cursor-pointer"
          >
            Cancelar
          </button>
        </form>
      )}

      {/* Confirmación de lectura ("Visto por...") debajo de la burbuja */}
      {seenBy.length > 0 && (
        <div
          title={`Visto por: ${seenBy.map((m) => m.name).join(", ")}`}
          className={`mt-1 flex items-center gap-1 text-[10px] font-semibold text-[#9A968E] ${
            isOwn ? "justify-end pr-1" : "ml-10"
          }`}
        >
          <CheckCheck className="w-3 h-3 text-[#3B82F6]" />
          <span className="truncate max-w-[240px]">
            Visto por {seenBy.map((m) => m.name).join(", ")}
          </span>
        </div>
      )}
    </div>
  );
}
