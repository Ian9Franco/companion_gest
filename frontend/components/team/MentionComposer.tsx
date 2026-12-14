"use client";

import React, { useMemo, useRef, useState } from "react";
import { Send, X } from "lucide-react";
import { TeamMember, TeamMessage } from "@/lib/types";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";

interface MentionComposerProps {
  draft: string;
  onDraftChange: (next: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  disabled: boolean;
  placeholder: string;
  members: TeamMember[];
  replyTo: TeamMessage | null;
  replyAuthor?: TeamMember;
  onCancelReply: () => void;
}

/**
 * Compositor de chat con barra de respuesta citada y autocompletado `@mención`
 * navegable con teclado (Flechas + Enter/Tab) o clic.
 */
export function MentionComposer({
  draft,
  onDraftChange,
  onSubmit,
  disabled,
  placeholder,
  members,
  replyTo,
  replyAuthor,
  onCancelReply,
}: MentionComposerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [highlightIdx, setHighlightIdx] = useState(0);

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

  return (
    <div className="chat-composer sticky z-20 bottom-[calc(5.5rem+env(safe-area-inset-bottom)+var(--keyboard-overlap,0px))] lg:bottom-0 bg-white pt-3 mt-3 border-t border-[#E6E2D8] space-y-2 relative">
      {showMenu && mentionMatch && (
        <div className="absolute left-0 right-16 bottom-full mb-2 rounded-2xl bg-white border border-[#E6E2D8] shadow-[var(--shadow-float)] p-1.5 z-30 max-h-48 overflow-y-auto space-y-0.5">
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
        </div>
      )}

      {replyTo && (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] border-l-2 border-l-[#141413] px-3 py-1.5 text-xs">
          <div className="min-w-0">
            <span className="text-[10px] font-extrabold text-[#141413] block">
              Respondiendo a {replyAuthor?.name ?? "Equipo"}
            </span>
            <span className="text-[11px] text-[#5C5A55] truncate block">
              {replyTo.content}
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
        </div>
      )}

      <form onSubmit={onSubmit} className="flex gap-2">
        <input
          ref={inputRef}
          type="text"
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          placeholder={placeholder}
          className="flex-1 min-w-0 min-h-11 rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] px-4 py-2.5 text-base focus:outline-none focus:border-[#141413] disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={disabled}
          className="min-h-11 shrink-0 rounded-xl bg-[#141413] text-white px-4 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#2A2A28] cursor-pointer disabled:opacity-50"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Enviar</span>
        </button>
      </form>
    </div>
  );
}
