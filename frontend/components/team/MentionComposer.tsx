"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ImagePlus, Loader2, Send, Smile, X } from "lucide-react";
import { TeamMember, TeamMessage } from "@/lib/types";
import {
  EXPAND_PANEL_VARIANTS,
  MOTION_SPRINGS,
  POPOVER_VARIANTS,
} from "@/lib/motion/presets";
import {
  ChatMediaAttachment,
  formatMessagePreview,
  uploadChatImage,
} from "@/lib/chatMedia";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import { EmojiPickerPopover, GifPickerPopover } from "./ChatAttachmentPickers";

interface MentionComposerProps {
  draft: string;
  onDraftChange: (next: string) => void;
  attachments: ChatMediaAttachment[];
  onAttachmentsChange: React.Dispatch<React.SetStateAction<ChatMediaAttachment[]>>;
  onQuickSendGif: (gifUrl: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  disabled: boolean;
  flavorId: string;
  channelId: string;
  placeholder: string;
  members: TeamMember[];
  replyTo: TeamMessage | null;
  replyAuthor?: TeamMember;
  onCancelReply: () => void;
  onToast: (text: string) => void;
}

/**
 * Compositor de chat estilo WhatsApp / Instagram DM:
 * - Barra de respuesta citada con vista previa limpia.
 * - Autocompletado `@mención` navegable con teclado.
 * - Adjuntos: selector de Emojis, buscador de GIFs (Giphy), subida de imágenes y pegado desde portapapeles.
 */
export function MentionComposer({
  draft,
  onDraftChange,
  attachments,
  onAttachmentsChange,
  onQuickSendGif,
  onSubmit,
  disabled,
  flavorId,
  channelId,
  placeholder,
  members,
  replyTo,
  replyAuthor,
  onCancelReply,
  onToast,
}: MentionComposerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const composerRef = useRef<HTMLDivElement>(null);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [openPopover, setOpenPopover] = useState<"emoji" | "gif" | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!openPopover) return;
    const onPointerDown = (e: MouseEvent) => {
      if (composerRef.current && !composerRef.current.contains(e.target as Node)) {
        setOpenPopover(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenPopover(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openPopover]);

  const mentionMatch = useMemo(() => {
    const match = draft.match(/(?:^|\s)@([^\s@]*)$/);
    if (!match) return null;
    const query = match[1].toLowerCase();
    const list = members.filter((m) => m.name.toLowerCase().includes(query));
    return { query, list, fullMatch: match[0] };
  }, [draft, members]);

  const showMenu = Boolean(mentionMatch && mentionMatch.list.length > 0 && !disabled);
  const safeIdx = showMenu && mentionMatch ? highlightIdx % mentionMatch.list.length : 0;

  const insertMention = (member: TeamMember) => {
    const next = draft.replace(/(^|\s)@[^\s@]*$/, `$1@${member.name} `);
    onDraftChange(next);
    setHighlightIdx(0);
    inputRef.current?.focus();
  };

  const insertEmoji = (emoji: string) => {
    const input = inputRef.current;
    if (!input) {
      onDraftChange(`${draft}${emoji}`);
      return;
    }
    const start = input.selectionStart ?? draft.length;
    const end = input.selectionEnd ?? draft.length;
    const next = `${draft.slice(0, start)}${emoji}${draft.slice(end)}`;
    onDraftChange(next);
    window.requestAnimationFrame(() => {
      input.focus();
      const pos = start + emoji.length;
      input.setSelectionRange(pos, pos);
    });
  };

  const handleImageFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (list.length === 0) return;
    const remainingSlots = Math.max(0, 4 - attachments.length);
    if (remainingSlots === 0) {
      onToast("Podés adjuntar hasta 4 imágenes por mensaje.");
      return;
    }

    setUploading(true);
    try {
      const added: ChatMediaAttachment[] = [];
      for (const file of list.slice(0, remainingSlots)) {
        added.push(await uploadChatImage(file, flavorId, channelId));
      }
      if (added.length > 0 && composerRef.current) {
        onAttachmentsChange((prev) => [...prev, ...added]);
      }
    } catch (error) {
      onToast(
        error instanceof Error ? error.message : "No se pudo adjuntar la imagen."
      );
    } finally {
      setUploading(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    if (disabled) return;
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageFiles: File[] = [];
    for (let i = 0; i < items.length; i++) {
      if (items[i].type.startsWith("image/")) {
        const file = items[i].getAsFile();
        if (file) imageFiles.push(file);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      void handleImageFiles(imageFiles);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showMenu || !mentionMatch) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightIdx((i) => (i + 1) % mentionMatch.list.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightIdx((i) => (i - 1 + mentionMatch.list.length) % mentionMatch.list.length);
    } else if (e.key === "Enter" || e.key === "Tab") {
      e.preventDefault();
      insertMention(mentionMatch.list[safeIdx]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      onDraftChange(`${draft} `);
    }
  };

  const canSend =
    !disabled && !uploading && (draft.trim().length > 0 || attachments.length > 0);

  return (
    <div
      ref={composerRef}
      className="relative z-20 bg-white pt-2 mt-2 border-t border-[#E6E2D8] space-y-2 lg:pt-3 lg:mt-3"
    >
      {/* Menú de @menciones */}
      <AnimatePresence>
        {showMenu && mentionMatch && (
          <motion.div
            key="mention-menu"
            variants={POPOVER_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="absolute left-0 right-16 bottom-full mb-2 rounded-2xl bg-white border border-[#E6E2D8] shadow-[var(--shadow-float)] p-1.5 z-30 max-h-48 overflow-y-auto space-y-0.5"
          >
            <p className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#9A968E]">
              Mencionar integrante
            </p>
            {mentionMatch.list.map((member, idx) => (
              <button
                key={member.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertMention(member);
                }}
                className={`w-full flex items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-bold cursor-pointer ${
                  idx === safeIdx
                    ? "bg-[#141413] text-white"
                    : "text-[#141413] hover:bg-[#FAF8F3]"
                }`}
              >
                <ProfileAvatar
                  icon={member.icon}
                  color={member.color}
                  avatarUrl={member.avatarUrl}
                  size="xs"
                />
                <span className="truncate">{member.name}</span>
                <span className="text-[10px] opacity-65 ml-auto truncate max-w-[140px]">
                  {member.role}
                </span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Popovers flotantes de Emoji y GIF (Giphy) */}
      <AnimatePresence>
        {openPopover === "emoji" && !disabled && (
          <motion.div
            key="emoji-popover"
            variants={POPOVER_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="absolute left-0 bottom-full mb-2 z-40"
          >
            <EmojiPickerPopover
              onSelect={insertEmoji}
              onClose={() => setOpenPopover(null)}
            />
          </motion.div>
        )}
        {openPopover === "gif" && !disabled && (
          <motion.div
            key="gif-popover"
            variants={POPOVER_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="absolute right-0 bottom-full mb-2 z-40"
          >
            <GifPickerPopover
              onSelectGif={(url) => {
                setOpenPopover(null);
                if (draft.trim() || attachments.length > 0) {
                  onAttachmentsChange((prev) => [...prev.slice(0, 3), { kind: "gif", url }]);
                  inputRef.current?.focus();
                } else {
                  onQuickSendGif(url);
                }
              }}
              onClose={() => setOpenPopover(null)}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cita activa de respuesta */}
      <AnimatePresence>
        {replyTo && (
          <motion.div
            key={`reply-${replyTo.id}`}
            variants={EXPAND_PANEL_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-3 py-1.5 text-xs"
          >
            <div className="min-w-0">
              <span className="text-[10px] font-extrabold text-[#141413] block">
                Respondiendo a {replyAuthor?.name ?? "Equipo"}
              </span>
              <span className="text-[11px] text-[#5C5A55] truncate block">
                {formatMessagePreview(replyTo.content, 100)}
              </span>
            </div>
            <button
              type="button"
              onClick={onCancelReply}
              title="Cancelar respuesta"
              className="w-6 h-6 rounded-full hover:bg-[#E6E2D8] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Vista previa de imágenes / GIFs pendientes */}
      <AnimatePresence>
        {(attachments.length > 0 || uploading) && (
          <motion.div
            key="attachments-strip"
            variants={EXPAND_PANEL_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="flex flex-wrap items-center gap-2 rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] p-2"
          >
            {attachments.map((att, idx) => (
              <motion.div
                key={`${att.url.slice(0, 32)}-${idx}`}
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={MOTION_SPRINGS.snappy}
                className="relative w-16 h-16 rounded-xl overflow-hidden border border-[#E6E2D8] bg-white shrink-0"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={att.previewUrl ?? att.url}
                  alt="Adjunto listo para enviar"
                  className="w-full h-full object-cover"
                />
                {att.kind === "gif" && (
                  <span className="absolute bottom-0.5 left-0.5 rounded bg-black/70 px-1 text-[8px] font-extrabold text-white">
                    GIF
                  </span>
                )}
                <button
                  type="button"
                  onClick={() =>
                    onAttachmentsChange((prev) => prev.filter((_, i) => i !== idx))
                  }
                  aria-label="Quitar adjunto"
                  className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </motion.div>
            ))}
            {uploading && (
              <div className="w-16 h-16 rounded-xl border border-dashed border-[#E6E2D8] flex flex-col items-center justify-center gap-1 text-[10px] text-[#9A968E]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Subiendo</span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Input oculto de selección de imágenes */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleImageFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {/* Barra compositora estilo Instagram / WhatsApp */}
      <form
        onSubmit={(e) => {
          setOpenPopover(null);
          onSubmit(e);
        }}
        className="flex min-w-0 max-w-full items-center gap-1.5"
      >
        <div className="flex-1 min-w-0 flex items-center gap-0.5 sm:gap-1 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-primary)] focus-within:border-[var(--ui-focus)] px-1.5 sm:px-2 py-1 transition-colors">
          <button
            type="button"
            disabled={disabled}
            onClick={() => setOpenPopover((p) => (p === "emoji" ? null : "emoji"))}
            title="Emojis"
            aria-label="Abrir selector de emojis"
            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-colors disabled:opacity-40 ${
              openPopover === "emoji"
                ? "bg-[var(--ui-action-bg)] text-[var(--ui-action-text)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-canvas-alt)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Smile className="w-4 h-4" />
          </button>

          <input
            ref={inputRef}
            type="text"
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            disabled={disabled}
            placeholder={placeholder}
            className="chat-composer-input flex-1 min-w-0 min-h-9 bg-transparent px-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:outline-none disabled:opacity-60"
          />

          <button
            type="button"
            disabled={disabled || uploading}
            onClick={() => {
              setOpenPopover(null);
              fileInputRef.current?.click();
            }}
            title="Adjuntar imagen (o pegá con Ctrl+V)"
            aria-label="Adjuntar imagen"
            className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-[var(--text-secondary)] hover:bg-[var(--bg-canvas-alt)] hover:text-[var(--text-primary)] cursor-pointer transition-colors disabled:opacity-40"
          >
            <ImagePlus className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={disabled}
            onClick={() => setOpenPopover((p) => (p === "gif" ? null : "gif"))}
            title="Buscar GIF en Giphy"
            aria-label="Abrir buscador de GIFs"
            className={`h-7 px-2 rounded-full text-[10px] font-extrabold tracking-wide shrink-0 cursor-pointer transition-colors disabled:opacity-40 ${
              openPopover === "gif"
                ? "bg-[var(--ui-action-bg)] text-[var(--ui-action-text)]"
                : "border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            }`}
          >
            GIF
          </button>
        </div>

        <motion.button
          type="submit"
          whileHover={canSend ? { scale: 1.03 } : undefined}
          whileTap={canSend ? { scale: 0.94 } : undefined}
          transition={MOTION_SPRINGS.snappy}
          disabled={!canSend}
          className="min-h-10 shrink-0 rounded-full bg-[#141413] text-white px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#2A2A28] cursor-pointer disabled:opacity-45 transition-opacity"
        >
          <Send className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Enviar</span>
        </motion.button>
      </form>
    </div>
  );
}
