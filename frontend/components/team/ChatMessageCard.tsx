"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { BookmarkPlus, CheckCheck, Reply, Video } from "lucide-react";
import { Client, TaskItem, TeamMember, TeamMessage } from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import { ChatMessageBody } from "./ChatMessageBody";

interface ChatMessageCardProps {
  msg: TeamMessage;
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
 * Tarjeta de mensaje del chat de equipo:
 * - Botones de acción (Responder y Guardar en ficha) visibles solo al hover/foco.
 * - Cita interactiva cuando responde a otro mensaje.
 * - Hora exacta + tooltip con fecha completa.
 * - Confirmación de lectura ("Visto por...") con doble tilde.
 */
export function ChatMessageCard({
  msg,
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

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={MOTION_SPRINGS.snappy}
      id={`msg-${msg.id}`}
      className="group flex items-start gap-3 rounded-2xl"
    >
      <ProfileAvatar
        icon={author?.icon ?? "sparkles"}
        color={author?.color ?? "#FCE694"}
        avatarUrl={author?.avatarUrl}
        size="sm"
      />
      <div className="flex-1 min-w-0 rounded-2xl bg-[#FAF8F3] border border-[#E6E2D8] p-3 transition-colors group-hover:border-[#CFC9BC]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs font-bold text-[#141413] truncate">
              {author?.name ?? "Equipo"}
            </span>
            {author?.isAgent && (
              <span className="rounded bg-[#E5DEFF] text-[#4C1D95] px-1.5 py-0.2 text-[9px] font-extrabold uppercase">
                IA
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Acciones solo al hacer hover o foco */}
            <div
              className={`flex items-center gap-1 transition-opacity ${
                savingOpen
                  ? "opacity-100"
                  : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
              }`}
            >
              <button
                type="button"
                onClick={() => onReply(msg)}
                title="Responder mensaje"
                className="inline-flex items-center gap-1 rounded-lg bg-white border border-[#E6E2D8] hover:border-[#141413] px-2 py-0.5 text-[10px] font-bold text-[#5C5A55] hover:text-[#141413] cursor-pointer"
              >
                <Reply className="w-3 h-3" />
                <span className="hidden sm:inline">Responder</span>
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
                className="inline-flex items-center gap-1 rounded-lg bg-white border border-[#E6E2D8] hover:border-[#141413] px-2 py-0.5 text-[10px] font-bold text-[#5C5A55] hover:text-[#141413] cursor-pointer"
              >
                <BookmarkPlus className="w-3 h-3" />
                <span className="hidden sm:inline">Ficha</span>
              </button>
            </div>

            {msg.sendState === "sending" && (
              <span className="text-[10px] font-bold text-[#9A968E]">Enviando</span>
            )}
            {msg.sendState === "failed" && (
              <button
                type="button"
                onClick={() => onRetry(msg.id)}
                title={msg.sendError || "No se pudo enviar"}
                className="rounded-md bg-[#FAD4C0] px-2 py-0.5 text-[10px] font-bold text-[#4A1E05] cursor-pointer"
              >
                Reintentar
              </button>
            )}

            <span
              title={formatFullTimestamp(msg.createdAt, msg.timestamp)}
              className="text-[10px] text-[#9A968E] tabular-nums"
            >
              {msg.timestamp}
            </span>
          </div>
        </div>

        {/* Cita del mensaje respondido */}
        {replyTo ? (
          <button
            type="button"
            onClick={() => onJumpToMessage(replyTo.id)}
            className="mt-1.5 w-full text-left rounded-xl bg-white/85 border-l-2 border-[#141413] px-2.5 py-1.5 text-[11px] hover:bg-white transition-colors cursor-pointer"
          >
            <span className="font-bold text-[#141413] block text-[10px]">
              Respondiendo a {replyAuthor?.name ?? "Equipo"}
            </span>
            <span className="text-[#5C5A55] line-clamp-1">{replyTo.content}</span>
          </button>
        ) : msg.replyToId ? (
          <button
            type="button"
            onClick={() => onJumpToMessage(msg.replyToId!)}
            className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-white/85 border border-[#E6E2D8] px-2 py-0.5 text-[10px] font-semibold text-[#5C5A55] hover:text-[#141413] cursor-pointer"
          >
            <Reply className="w-3 h-3" />
            <span>Ver mensaje respondido</span>
          </button>
        ) : null}

        <ChatMessageBody text={msg.content} onToast={onToast} />

        {msg.sendState === "failed" && msg.sendError && (
          <p className="mt-1 text-[10px] font-semibold text-[#7C2D12]">{msg.sendError}</p>
        )}

        {savingOpen && (
          <form
            className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl bg-white border border-[#E6E2D8] p-2"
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

        {linkedTask && (
          <div className="mt-2 inline-flex items-center gap-2 rounded-lg bg-white border border-[#E6E2D8] px-3 py-1 text-[11px] font-semibold">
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#141413] text-white px-3 py-1 text-[11px] font-semibold"
            >
              <Video className="w-3 h-3" /> Abrir Google Meet
            </a>
          </div>
        )}

        {/* Confirmación de lectura ("Visto por...") */}
        {seenBy.length > 0 && (
          <div
            title={`Visto por: ${seenBy.map((m) => m.name).join(", ")}`}
            className="mt-1.5 flex items-center justify-end gap-1 text-[10px] font-semibold text-[#5C5A55]"
          >
            <CheckCheck className="w-3 h-3 text-[#3B82F6]" />
            <span className="truncate max-w-[220px]">
              Visto por {seenBy.map((m) => m.name).join(", ")}
            </span>
          </div>
        )}
      </div>
    </motion.div>
  );
}
