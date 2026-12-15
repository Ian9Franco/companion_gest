"use client";

import { trackButtonEdge } from "@/lib/trackButtonEdge";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { BookmarkPlus, CheckCheck, MessageCircle, Reply, Video } from "lucide-react";
import { Client, TaskItem, TeamMember, TeamMessage } from "@/lib/types";
import { formatMessagePreview, isEmojiOnly, parseChatMedia } from "@/lib/chatMedia";
import { flashHighlightElement } from "@/lib/flashHighlight";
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
  isDirect?: boolean;
  /** Anima el popup de entrada cuando el mensaje acaba de enviarse o recibirse. */
  animatePopup?: boolean;
  onReply: (msg: TeamMessage) => void;
  onReplyInDirect?: (msg: TeamMessage, memberId: string) => void;
  onDirectMessage?: (memberId: string) => void;
  onJumpToMessage: (messageId: string) => void;
  onRetry: (messageId: string) => void;
  onSaveToClient: (messageId: string, clientId: string) => Promise<boolean>;
  onToast: (text: string) => void;
}

function listRefAncestor(node: HTMLElement | null): HTMLElement | null {
  let el: HTMLElement | null = node?.parentElement ?? null;
  while (el) {
    if (el.hasAttribute("data-mobile-chrome-scroller")) return el;
    const style = window.getComputedStyle(el);
    if (/(auto|scroll)/.test(style.overflowY)) return el;
    el = el.parentElement;
  }
  return null;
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
  isDirect = false,
  animatePopup = false,
  onReply,
  onReplyInDirect,
  onDirectMessage,
  onJumpToMessage,
  onRetry,
  onSaveToClient,
  onToast,
}: ChatMessageCardProps) {
  const [savingOpen, setSavingOpen] = useState(false);
  const [replyMenuOpen, setReplyMenuOpen] = useState(false);
  const [memberMenuOpen, setMemberMenuOpen] = useState(false);
  const [noteClientId, setNoteClientId] = useState(defaultClientId);
  const replyMenuRef = useRef<HTMLDivElement>(null);
  const replyBtnRef = useRef<HTMLButtonElement>(null);
  const memberMenuRef = useRef<HTMLDivElement>(null);
  const memberBtnRef = useRef<HTMLButtonElement>(null);
  const [replyMenuFixed, setReplyMenuFixed] = useState<{
    left: number;
    top: number;
    width: number;
  } | null>(null);
  const [memberMenuFixed, setMemberMenuFixed] = useState<{
    left: number;
    top: number;
    width: number;
  } | null>(null);
  const activeClients = clients.filter((c) => !c.archivedAt);
  const canDirectAuthor = Boolean(
    !isOwn && author && !author.isAgent && onDirectMessage && !isDirect
  );
  const canReplyInDirect = Boolean(!isOwn && !isDirect && author && !author.isAgent && onReplyInDirect);

  useEffect(() => {
    if (!replyMenuOpen && !memberMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (replyMenuOpen && replyMenuRef.current && !replyMenuRef.current.contains(target)) {
        setReplyMenuOpen(false);
      }
      if (memberMenuOpen && memberMenuRef.current && !memberMenuRef.current.contains(target)) {
        setMemberMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setReplyMenuOpen(false);
        setMemberMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [replyMenuOpen, memberMenuOpen]);

  useLayoutEffect(() => {
    if (!replyMenuOpen) {
      setReplyMenuFixed(null);
      return;
    }
    const btn = replyBtnRef.current;
    if (!btn) return;

    const placeMenu = () => {
      const rect = btn.getBoundingClientRect();
      const width = Math.min(220, window.innerWidth - 16);
      let left = isOwn ? rect.left : rect.right - width;
      left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
      const top = Math.max(12, rect.top - 6);
      setReplyMenuFixed({ left, top, width });
    };

    placeMenu();
    window.addEventListener("resize", placeMenu);
    const scrollRoot = listRefAncestor(btn);
    scrollRoot?.addEventListener("scroll", placeMenu, { passive: true });
    window.addEventListener("scroll", placeMenu, { passive: true });
    return () => {
      window.removeEventListener("resize", placeMenu);
      scrollRoot?.removeEventListener("scroll", placeMenu);
      window.removeEventListener("scroll", placeMenu);
    };
  }, [replyMenuOpen, isOwn]);

  useLayoutEffect(() => {
    if (!memberMenuOpen) {
      setMemberMenuFixed(null);
      return;
    }
    const btn = memberBtnRef.current;
    if (!btn) return;

    const placeMenu = () => {
      const rect = btn.getBoundingClientRect();
      const width = Math.min(220, window.innerWidth - 16);
      let left = rect.left;
      left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
      const top = Math.max(12, rect.top - 6);
      setMemberMenuFixed({ left, top, width });
    };

    placeMenu();
    window.addEventListener("resize", placeMenu);
    const scrollRoot = listRefAncestor(btn);
    scrollRoot?.addEventListener("scroll", placeMenu, { passive: true });
    window.addEventListener("scroll", placeMenu, { passive: true });
    return () => {
      window.removeEventListener("resize", placeMenu);
      scrollRoot?.removeEventListener("scroll", placeMenu);
      window.removeEventListener("scroll", placeMenu);
    };
  }, [memberMenuOpen]);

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
      className={`chat-message-actions relative flex flex-nowrap items-center gap-1 shrink-0 transition-opacity ${
        savingOpen || replyMenuOpen
          ? "opacity-100"
          : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100"
      }`}
    >
      <div ref={replyMenuRef} className="relative">
        <button
          ref={replyBtnRef}
          type="button"
          onClick={() => {
            if (canReplyInDirect) {
              setReplyMenuOpen((open) => !open);
              setMemberMenuOpen(false);
              setSavingOpen(false);
            } else {
              onReply(msg);
            }
          }}
          title="Responder mensaje"
          aria-label="Responder mensaje"
          aria-expanded={canReplyInDirect ? replyMenuOpen : undefined}
          className="keep-light w-7 h-7 rounded-full bg-white border border-[#E6E2D8] hover:border-[#141413] flex items-center justify-center text-[#5C5A55] hover:text-[#141413] cursor-pointer shadow-2xs transition-colors"
        >
          <Reply className="w-3.5 h-3.5" />
        </button>
        {canReplyInDirect && replyMenuOpen && author && replyMenuFixed && (
          <div
            className="keep-light fixed z-[80] rounded-xl border border-[#E6E2D8] bg-white p-1.5 shadow-[var(--shadow-float)] space-y-0.5 -translate-y-full"
            style={{
              left: replyMenuFixed.left,
              top: replyMenuFixed.top,
              width: replyMenuFixed.width,
            }}
          >
            <button
              type="button"
              onClick={() => {
                setReplyMenuOpen(false);
                onReply(msg);
              }}
              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-[#141413] hover:bg-[#FAF8F3] cursor-pointer transition-colors"
            >
              <Reply className="w-3.5 h-3.5 text-[#5C5A55] shrink-0" />
              <span className="min-w-0">Responder en este canal</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setReplyMenuOpen(false);
                onReplyInDirect?.(msg, author.id);
              }}
              className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] font-bold text-[#141413] hover:bg-[#FAF8F3] cursor-pointer transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[var(--ui-accent-ink)] shrink-0" />
              <span className="min-w-0 break-words">Responder por DM a {author.name}</span>
            </button>
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={() => {
          const preferred = activeClients.some((c) => c.id === defaultClientId)
            ? defaultClientId
            : (activeClients[0]?.id ?? "");
          setNoteClientId(preferred);
          setReplyMenuOpen(false);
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

  // Animaciones distintas: enviados salen con impulso ágil desde abajo-derecha; recibidos entran con rebote elástico desde la izquierda.
  const popupInitial = animatePopup
    ? isOwn
      ? { opacity: 0, y: 18, x: 14, scale: 0.86 }
      : { opacity: 0, y: 8, x: -20, scale: 0.92 }
    : false;

  const popupTransition = isOwn
    ? { type: "spring" as const, stiffness: 460, damping: 28, mass: 0.68 }
    : { type: "spring" as const, stiffness: 300, damping: 20, mass: 0.88 };

  return (
    <motion.div
      id={`msg-${msg.id}`}
      initial={popupInitial}
      animate={{ opacity: 1, y: 0, x: 0, scale: 1 }}
      transition={popupTransition}
      style={{ transformOrigin: isOwn ? "bottom right" : "bottom left" }}
      className={`group flex max-w-full min-w-0 flex-col overflow-x-clip ${isGroupedWithPrev ? "mt-1" : "mt-3"} ${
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
        className={`flex min-w-0 max-w-full items-end gap-1.5 sm:gap-2 w-full ${
          isOwn ? "justify-end" : "justify-start"
        }`}
      >
        {/* Avatar al pie del último mensaje del bloque para mensajes recibidos */}
        {!isOwn && (
          <div ref={memberMenuRef} className="relative w-8 shrink-0 flex justify-center">
            {showAvatar ? (
              canDirectAuthor && author ? (
                <>
                  <button
                    ref={memberBtnRef}
                    type="button"
                    onClick={() => {
                      setMemberMenuOpen((open) => !open);
                      setReplyMenuOpen(false);
                    }}
                    title={`Opciones de ${author.name}`}
                    aria-label={`Enviar mensaje directo a ${author.name}`}
                    aria-expanded={memberMenuOpen}
                    className="rounded-full cursor-pointer transition-transform hover:scale-110 active:scale-95 focus-visible:outline-none"
                  >
                    <ProfileAvatar
                      icon={author.icon}
                      color={author.color}
                      avatarUrl={author.avatarUrl}
                      size="sm"
                    />
                  </button>
                  {memberMenuOpen && memberMenuFixed && (
                    <div
                      className="keep-light fixed z-[80] rounded-xl border border-[#E6E2D8] bg-white p-2 shadow-[var(--shadow-float)] space-y-1.5 -translate-y-full"
                      style={{
                        left: memberMenuFixed.left,
                        top: memberMenuFixed.top,
                        width: memberMenuFixed.width,
                      }}
                    >
                      <div className="flex items-center gap-2 px-1">
                        <ProfileAvatar
                          icon={author.icon}
                          color={author.color}
                          avatarUrl={author.avatarUrl}
                          size="xs"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-[#141413] truncate">{author.name}</p>
                          {author.role && (
                            <p className="text-[10px] text-[#5C5A55] truncate">{author.role}</p>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMemberMenuOpen(false);
                          onDirectMessage?.(author.id);
                        }}
                        className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-[#141413] text-white px-2.5 py-1.5 text-[11px] font-bold hover:opacity-90 cursor-pointer transition-opacity"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Enviar mensaje directo</span>
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <ProfileAvatar
                  icon={author?.icon ?? "sparkles"}
                  color={author?.color ?? "#FCE694"}
                  avatarUrl={author?.avatarUrl}
                  size="sm"
                />
              )
            ) : null}
          </div>
        )}

        {/* Acciones flotantes a la izquierda para mensajes propios (estilo Instagram DM) */}
        {isOwn && <div className="self-center">{actionControls}</div>}

        {/* Burbuja principal */}
        <div
          data-message-bubble
          className={`relative w-fit max-w-[min(82%,calc(100vw-5.5rem))] sm:max-w-[72%] min-w-0 transition-colors ${bubbleRadius} ${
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
            <Link
              href={
                (linkedTask.itemType ?? "publication") === "task"
                  ? `/tasks?task=${encodeURIComponent(linkedTask.id)}`
                  : `/planner?task=${encodeURIComponent(linkedTask.id)}`
              }
              onPointerMove={trackButtonEdge}
              onClick={(e) => flashHighlightElement(e.currentTarget, 900)}
              data-chat-task-link
              className={`chat-task-link ui-edge-light relative mt-2 block w-full min-w-0 text-left rounded-xl px-2.5 py-1.5 text-[11px] transition-opacity hover:opacity-90 ${
                isOwn ? "chat-bubble-own-quote" : "chat-bubble-other-quote"
              }`}
            >
              <span className="font-bold block text-[10px]">
                {(linkedTask.itemType ?? "publication") === "task"
                  ? "Tarea · Tablero"
                  : "Tarea · Planificador"}
              </span>
              <span className="line-clamp-2 font-semibold leading-snug">{linkedTask.title}</span>
            </Link>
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
    </motion.div>
  );
}
