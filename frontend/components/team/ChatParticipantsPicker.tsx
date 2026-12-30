"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Users } from "lucide-react";
import { TeamMember } from "@/lib/types";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";

interface ChatParticipantsPickerProps {
  members: TeamMember[];
  currentUserId?: string;
  /** `null` = todos los miembros del equipo; array no vacío = solo los seleccionados. */
  value: string[] | null;
  onChange: (next: string[] | null) => void;
}

/**
 * Selector compacto de participantes para chats de clientes/personalizados:
 * "Todos" por defecto, o selección manual de integrantes (siempre incluye al usuario actual).
 */
export function ChatParticipantsPicker({
  members,
  currentUserId,
  value,
  onChange,
}: ChatParticipantsPickerProps) {
  const isAll = value === null;
  const selectableMembers = members.filter((m) => !m.isAgent);
  const selectedSet = new Set(value ?? []);

  const switchToAll = () => onChange(null);

  const switchToSome = () => {
    if (value && value.length > 0) return;
    const initial = currentUserId
      ? [currentUserId]
      : selectableMembers[0]
        ? [selectableMembers[0].id]
        : [];
    onChange(initial);
  };

  const toggleMember = (memberId: string) => {
    // El usuario actual siempre permanece incluido para no bloquearse a sí mismo.
    if (memberId === currentUserId) return;
    const next = new Set(value ?? (currentUserId ? [currentUserId] : []));
    if (next.has(memberId)) next.delete(memberId);
    else next.add(memberId);
    if (currentUserId) next.add(currentUserId);
    onChange([...next]);
  };

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 rounded-xl border border-[#E6E2D8] bg-[#FAF8F3] p-0.5 text-[11px] font-bold">
        <button
          type="button"
          aria-pressed={isAll}
          onClick={switchToAll}
          className={`rounded-lg px-2 py-1.5 cursor-pointer transition-colors ${
            isAll
              ? "bg-[#141413] text-white"
              : "text-[#5C5A55] hover:text-[#141413]"
          }`}
        >
          Todos ({selectableMembers.length})
        </button>
        <button
          type="button"
          aria-pressed={!isAll}
          onClick={switchToSome}
          className={`rounded-lg px-2 py-1.5 cursor-pointer transition-colors ${
            !isAll
              ? "bg-[#141413] text-white"
              : "text-[#5C5A55] hover:text-[#141413]"
          }`}
        >
          Algunos{!isAll ? ` (${selectedSet.size})` : ""}
        </button>
      </div>

      {!isAll && (
        <div className="max-h-40 overflow-y-auto space-y-1 pr-0.5">
          {selectableMembers.map((member) => {
            const isMe = member.id === currentUserId;
            const checked = isMe || selectedSet.has(member.id);
            return (
              <button
                key={member.id}
                type="button"
                disabled={isMe}
                onClick={() => toggleMember(member.id)}
                className={`w-full flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-bold transition-colors ${
                  isMe
                    ? "bg-[#FAF8F3] text-[#5C5A55] cursor-default"
                    : checked
                      ? "bg-[#141413]/8 text-[#141413] cursor-pointer"
                      : "text-[#5C5A55] hover:bg-[#FAF8F3] cursor-pointer"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <ProfileAvatar
                    icon={member.icon}
                    color={member.color}
                    avatarUrl={member.avatarUrl}
                    size="xs"
                  />
                  <span className="truncate">
                    {member.name}
                    {isMe ? " (vos)" : ""}
                  </span>
                </span>
                <span
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                    checked
                      ? "border-[#141413] bg-[#141413] text-white"
                      : "border-[#D8D4CB] bg-white"
                  }`}
                >
                  {checked && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Botón + popover en la cabecera del chat para ver y modificar quiénes participan
 * con el chat ya iniciado ("Todos" o integrantes específicos).
 */
export function ChatParticipantsButton({
  members,
  currentUserId,
  memberIds,
  onSave,
}: {
  members: TeamMember[];
  currentUserId?: string;
  memberIds?: string[] | null;
  onSave: (next: string[] | null) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string[] | null>(memberIds ?? null);
  const [saving, setSaving] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const t = window.setTimeout(
      () => setDraft(memberIds && memberIds.length > 0 ? [...memberIds] : null),
      0,
    );
    return () => window.clearTimeout(t);
  }, [open, memberIds]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const isRestricted = Boolean(memberIds && memberIds.length > 0);
  const label = isRestricted ? `${memberIds!.length} miembros` : "Todos";

  return (
    <div ref={popoverRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="Ver o cambiar participantes de este chat"
        className="inline-flex items-center gap-1 rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] hover:border-[#141413] px-2.5 py-1.5 text-[11px] font-bold cursor-pointer transition-colors"
      >
        <Users className="w-3.5 h-3.5" />
        <span>{label}</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 4 }}
            transition={MOTION_SPRINGS.snappy}
            className="keep-light absolute right-0 mt-1.5 z-40 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-[#E6E2D8] bg-white p-3 shadow-[var(--shadow-float)] space-y-2.5"
          >
            <div>
              <p className="text-xs font-bold text-[#141413]">Participantes del chat</p>
              <p className="text-[10px] text-[#5C5A55]">
                Elegí si participa todo el equipo o solo algunos integrantes.
              </p>
            </div>

            <ChatParticipantsPicker
              members={members}
              currentUserId={currentUserId}
              value={draft}
              onChange={setDraft}
            />

            <div className="flex items-center justify-end gap-1.5 pt-1 border-t border-[#E6E2D8]">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg border border-[#E6E2D8] px-2.5 py-1 text-[11px] font-bold text-[#5C5A55] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={async () => {
                  setSaving(true);
                  const ok = await onSave(draft);
                  setSaving(false);
                  if (ok) setOpen(false);
                }}
                className="rounded-lg bg-[#141413] text-white px-3 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-50"
              >
                {saving ? "Guardando..." : "Guardar"}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
