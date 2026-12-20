"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarPlus,
  Check,
  ClipboardPlus,
  MessageSquare,
  Share2,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import type { PhonePreviewMedia } from "@/components/clients/InstagramPhonePreview";

interface ShareInstagramMediaButtonProps {
  username: string;
  profileUrl: string;
  item: PhonePreviewMedia;
  /** URL de la diapositiva activa (útil cuando se comparte un carrusel). */
  activeMediaUrl?: string;
}

/**
 * Botón reutilizable para compartir una publicación, reel o historia desde
 * el ticket colgante de Instagram hacia:
 * - Tarea operativa (`itemType: "task"`)
 * - Entrada de Planificador (`itemType: "publication"`)
 * - Chat del equipo (incluye `![img](...)` para renderizar miniatura nativa)
 */
export function ShareInstagramMediaButton({
  username,
  profileUrl,
  item,
  activeMediaUrl,
}: ShareInstagramMediaButtonProps) {
  const router = useRouter();
  const { addTask, sendMessage, chatChannels, currentUser, members, openDirectMessage } = useAppStore();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"menu" | "chat">("menu");
  const [busyDm, setBusyDm] = useState<string | null>(null);
  const [doneLabel, setDoneLabel] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const kindLabel =
    item.kind === "story"
      ? "Historia"
      : (item.media_type ?? "").toUpperCase().includes("REEL")
        ? "Reel"
        : (item.media_type ?? "").toUpperCase().includes("CAROUSEL") ||
            (item.media_type ?? "").toUpperCase().includes("SIDECAR")
          ? "Carrusel"
          : "Publicación";

  const permalink = item.permalink || profileUrl;
  const thumbUrl = activeMediaUrl || item.thumbnail_url || item.media_url;

  const clientChannels = useMemo(
    () =>
      chatChannels.filter(
        (c) => !c.deletedAt && !c.archivedAt && c.id !== "general" && c.kind !== "dm",
      ),
    [chatChannels],
  );

  const dmTargets = useMemo(() => {
    return members
      .filter((m) => m.id && m.id !== currentUser?.id)
      .map((m) => {
        const existing = chatChannels.find(
          (ch) => ch.kind === "dm" && !ch.deletedAt && ch.participantIds.includes(m.id),
        );
        return {
          memberId: m.id,
          name: m.name,
          channelId: existing?.id ?? null,
        };
      });
  }, [members, chatChannels, currentUser?.id]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setMode("menu");
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setMode("menu");
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const showDone = (label: string) => {
    setDoneLabel(label);
    setMode("menu");
    window.setTimeout(() => {
      setDoneLabel(null);
      setOpen(false);
    }, 1100);
  };

  const createWorkItem = (itemType: "task" | "publication") => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const d = now.getDate();
    const isoDate = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const captionSnippet = item.caption ? item.caption.trim().slice(0, 140) : "";

    const isStory = item.kind === "story";
    const isCarousel = kindLabel === "Carrusel";
    const isVideo = kindLabel === "Reel";

    addTask({
      clientId: "",
      itemType,
      title: `Ref IG @${username} · ${kindLabel}`,
      description: [captionSnippet, permalink].filter(Boolean).join("\n\n"),
      status: itemType === "task" ? "a_planificar" : "planificada",
      priority: "media",
      category: "Gestión de Redes",
      contentType: isCarousel ? "Carrusel" : isVideo ? "Video" : "Foto",
      platforms: [isStory ? "IH" : "IG"],
      notes: "",
      internalNotes: `Compartido desde vista previa de @${username}`,
      planYear: y,
      planMonth: m,
      planDay: d,
      dayIndex: now.getDay(),
      durationDays: 1,
      startTime: "10:00",
      endTime: "10:30",
      dueDate: isoDate,
      assigneeIds: currentUser?.id ? [currentUser.id] : [],
      subtasks: [],
      tags: ["instagram"],
    });

    showDone(itemType === "task" ? "Tarea creada" : "En Planificador");
  };

  const shareToChannel = (channelId: string) => {
    const snippet = item.caption ? item.caption.trim().slice(0, 90) : "";
    // `parseChatMedia` renderiza `![img](url)` como miniatura nativa con lightbox en el chat.
    const isDirectImage =
      Boolean(thumbUrl) && !/\.(mp4|mov)(\?|$)/i.test(thumbUrl ?? "");
    const lines = [
      isDirectImage && thumbUrl ? `![img](${thumbUrl})` : null,
      `${kindLabel} de @${username}${snippet ? ` — ${snippet}` : ""}`,
      permalink,
    ].filter(Boolean);

    sendMessage(channelId, lines.join("\n"));
    setOpen(false);
    setMode("menu");
    router.push(`/team?channel=${encodeURIComponent(channelId)}`);
  };

  const shareToDm = async (memberId: string, existingChannelId: string | null) => {
    if (busyDm) return;
    if (existingChannelId) {
      shareToChannel(existingChannelId);
      return;
    }
    setBusyDm(memberId);
    try {
      const dmId = await openDirectMessage(memberId);
      if (dmId) shareToChannel(dmId);
    } finally {
      setBusyDm(null);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setMode("menu");
          setOpen((v) => !v);
        }}
        aria-label="Compartir"
        title="Compartir en tarea, planificador o chat"
        className="grid size-7 cursor-pointer place-items-center rounded-full bg-[var(--bg-muted)] text-[var(--text-primary)] hover:bg-[var(--border-subtle)]"
      >
        <Share2 className="size-3.5" />
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 top-full z-[140] mt-1.5 w-56 overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-primary)] shadow-[0_18px_40px_-10px_rgba(0,0,0,0.45)]"
        >
          {doneLabel ? (
            <div className="flex items-center justify-center gap-1.5 px-3 py-3 text-xs font-bold text-emerald-500">
              <Check className="size-4" />
              {doneLabel}
            </div>
          ) : mode === "menu" ? (
            <div className="space-y-0.5">
              <button
                type="button"
                onClick={() => createWorkItem("task")}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold hover:bg-[var(--bg-muted)]"
              >
                <ClipboardPlus className="size-3.5 shrink-0 text-[var(--text-muted)]" />
                <span>Crear tarea</span>
              </button>
              <button
                type="button"
                onClick={() => createWorkItem("publication")}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold hover:bg-[var(--bg-muted)]"
              >
                <CalendarPlus className="size-3.5 shrink-0 text-[var(--text-muted)]" />
                <span>Enviar a Planificador</span>
              </button>
              <button
                type="button"
                onClick={() => setMode("chat")}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-semibold hover:bg-[var(--bg-muted)]"
              >
                <MessageSquare className="size-3.5 shrink-0 text-[var(--text-muted)]" />
                <span>Enviar al Chat (miniatura)</span>
              </button>
            </div>
          ) : (
            <div className="space-y-0.5">
              <div className="flex items-center justify-between px-2 py-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Elegir canal
                </span>
                <button
                  type="button"
                  onClick={() => setMode("menu")}
                  className="cursor-pointer text-[10px] font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Volver
                </button>
              </div>
              <div className="max-h-56 overflow-y-auto space-y-0.5">
                <button
                  type="button"
                  onClick={() => shareToChannel("general")}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold hover:bg-[var(--bg-muted)]"
                >
                  <span className="truncate"># General del equipo</span>
                </button>

                {clientChannels.length > 0 && (
                  <>
                    <p className="px-2.5 pt-2 pb-0.5 text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Clientes
                    </p>
                    {clientChannels.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => shareToChannel(ch.id)}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold hover:bg-[var(--bg-muted)]"
                      >
                        <span className="truncate">{ch.name}</span>
                      </button>
                    ))}
                  </>
                )}

                {dmTargets.length > 0 && (
                  <>
                    <p className="px-2.5 pt-2 pb-0.5 text-[9.5px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Mensajes directos
                    </p>
                    {dmTargets.map((dm) => (
                      <button
                        key={dm.memberId}
                        type="button"
                        disabled={busyDm === dm.memberId}
                        onClick={() => void shareToDm(dm.memberId, dm.channelId)}
                        className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs font-semibold hover:bg-[var(--bg-muted)] disabled:opacity-50"
                      >
                        <span className="truncate">@{dm.name}</span>
                      </button>
                    ))}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
