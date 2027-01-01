"use client";

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ExternalLink, Pin, Send, Trash2, X } from "lucide-react";
import { UncPathChips } from "@/components/ui/UncPathChips";
import { useAppStore } from "@/lib/store";
import { DRAWER_PANEL_VARIANTS, EXPAND_PANEL_VARIANTS } from "@/lib/motion/presets";
import { ResourceComment, ResourceItem } from "@/lib/types";
import { getSupabaseClient } from "@/lib/supabase/client";
import { ensureRealtimeAuth } from "@/lib/supabase/teamRealtime";
import {
  fetchResourceComments,
  insertResourceComment,
} from "@/lib/supabase/roadmapSync";
import { ChatMessageBody } from "@/components/team/ChatMessageBody";

const ACK_TOKEN = "[ACK:OK]";

function formatDayHeader(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Sin fecha";
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86_400_000);
  if (d.toDateString() === today.toDateString()) {
    return `Hoy · ${d.toLocaleDateString("es-AR", { day: "2-digit", month: "short" })}`;
  }
  if (d.toDateString() === yesterday.toDateString()) {
    return `Ayer · ${d.toLocaleDateString("es-AR", { day: "2-digit", month: "short" })}`;
  }
  return d.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "short",
    year: d.getFullYear() !== today.getFullYear() ? "numeric" : undefined,
  });
}

interface ResourceDetailDrawerProps {
  resource: ResourceItem | null;
  onClose: () => void;
}

/**
 * Panel de lectura, edición y conversación para Recursos 2.0 (Links y Guías / SOPs internos).
 */
export function ResourceDetailDrawer({
  resource,
  onClose,
}: ResourceDetailDrawerProps) {
  const {
    members,
    currentUser,
    activeFlavor,
    updateResource,
    deleteResource,
    resourceCategories,
  } = useAppStore();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftContent, setDraftContent] = useState("");
  const [draftCats, setDraftCats] = useState<string[]>([]);
  const [comments, setComments] = useState<ResourceComment[]>([]);
  const [threadFilter, setThreadFilter] = useState<"all" | "comments" | "acks">("all");
  const [commentBody, setCommentBody] = useState("");
  const [commentError, setCommentError] = useState("");
  const [toast, setToast] = useState("");
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  useEffect(() => {
    if (!resource) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    let cancelled = false;
    let stop = () => {};

    const load = async () => {
      const rows = await fetchResourceComments(supabase, resource.id);
      if (!cancelled) setComments(rows);
    };

    void (async () => {
      await load();
      await ensureRealtimeAuth(supabase);
      if (cancelled) return;
      const topic = `res-comments:${resource.id}`;
      for (const existing of supabase.getChannels()) {
        if (existing.topic === `realtime:${topic}`) supabase.removeChannel(existing);
      }
      const ch = supabase
        .channel(topic)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "resource_comments",
            filter: `resource_id=eq.${resource.id}`,
          },
          () => void load()
        )
        .subscribe();
      stop = () => {
        void supabase.removeChannel(ch);
      };
    })();

    return () => {
      cancelled = true;
      stop();
    };
  }, [resource]);

  useEffect(() => {
    if (!resource) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [resource, onClose]);

  const startEdit = () => {
    if (!resource) return;
    setDraftTitle(resource.title);
    setDraftContent(resource.content ?? resource.description);
    setDraftCats(resource.categories ?? []);
    setEditing(true);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resource || !draftTitle.trim()) return;
    updateResource(resource.id, {
      title: draftTitle.trim(),
      content: draftContent,
      categories: draftCats,
    });
    setEditing(false);
  };

  const { acks, chatComments } = useMemo(() => {
    const ackUsers = new Map<string, string>();
    const regular: ResourceComment[] = [];
    for (const c of comments) {
      if (c.body.trim() === ACK_TOKEN) {
        const who = members.find((m) => m.id === c.authorId)?.name ?? "Equipo";
        ackUsers.set(c.authorId, who);
      } else {
        regular.push(c);
      }
    }
    return { acks: Array.from(ackUsers.entries()), chatComments: regular };
  }, [comments, members]);

  const myAcked = Boolean(currentUser && acks.some(([id]) => id === currentUser.id));

  const handleGiveOk = async () => {
    if (!resource || !currentUser || myAcked) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const err = await insertResourceComment(
      supabase,
      activeFlavor.id,
      resource.id,
      currentUser.id,
      ACK_TOKEN,
    );
    if (!err) {
      const rows = await fetchResourceComments(supabase, resource.id);
      setComments(rows);
    }
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resource) return;
    setCommentError("");
    const supabase = getSupabaseClient();
    if (!supabase || !currentUser) return;
    const err = await insertResourceComment(
      supabase,
      activeFlavor.id,
      resource.id,
      currentUser.id,
      commentBody
    );
    if (err) {
      setCommentError(err);
      return;
    }
    setCommentBody("");
    const rows = await fetchResourceComments(supabase, resource.id);
    setComments(rows);
  };

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {resource && (
        <motion.div
          key="resource-drawer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[110] flex justify-end overflow-hidden bg-black/40 backdrop-blur-[2px]"
          onClick={onClose}
        >
          <motion.div
            key={`resource-drawer-${resource.id}`}
            variants={DRAWER_PANEL_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            className="relative h-dvh w-full max-w-2xl overflow-y-auto overflow-x-hidden overscroll-y-contain touch-pan-y [-webkit-overflow-scrolling:touch] rounded-none border-l border-[#E6E2D8] bg-[#FAF8F3] px-4 pb-[calc(env(safe-area-inset-bottom,0px)+1.75rem)] pt-[calc(env(safe-area-inset-top,0px)+1rem)] space-y-5 shadow-2xl sm:p-5 lg:h-full lg:rounded-l-2xl"
          >
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E6E2D8] pb-3 sm:flex-nowrap">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 mb-1">
              <span className="rounded-md bg-[#141413] text-white px-2 py-0.5 text-[10px] font-bold uppercase">
                {resource.entryType === "sop" ? "SOP / Guía interna" : "Recurso externo"}
              </span>
              {resource.pinned && (
                <span className="inline-flex items-center gap-1 rounded-md bg-[#FCE694] text-[#452E04] px-2 py-0.5 text-[10px] font-bold">
                  <Pin className="w-2.5 h-2.5" /> Fijado
                </span>
              )}
              {(resource.categories ?? []).map((cat) => (
                <span
                  key={cat}
                  className="rounded-md bg-white border border-[#E6E2D8] px-2 py-0.5 text-[10px] font-semibold text-[#5C5A55]"
                >
                  {cat}
                </span>
              ))}
            </div>
            <h2 className="font-editorial text-xl font-bold text-[#141413]">
              {resource.title}
            </h2>
            <p className="text-[11px] text-[#9A968E] mt-0.5">
              Actualizado: {resource.updatedAt}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => updateResource(resource.id, { pinned: !resource.pinned })}
              title={resource.pinned ? "Quitar fijado" : "Fijar arriba"}
              className={`rounded-xl border px-2.5 py-1.5 text-xs font-bold cursor-pointer ${
                resource.pinned
                  ? "bg-[#FCE694] border-[#EED06B] text-[#452E04]"
                  : "bg-white border-[#E6E2D8] text-[#5C5A55]"
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
            </button>
            {!editing && (
              <button
                type="button"
                onClick={startEdit}
                className="rounded-xl bg-white border border-[#E6E2D8] hover:border-[#141413] px-3 py-1.5 text-xs font-bold cursor-pointer"
              >
                Editar
              </button>
            )}
            {confirmDelete ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#FAD4C0] px-2.5 py-1.5 text-[11px] font-bold text-[#7C2D12]">
                <button
                  type="button"
                  onClick={() => {
                    deleteResource(resource.id);
                    setConfirmDelete(false);
                    onClose();
                  }}
                  className="underline cursor-pointer"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="opacity-75 cursor-pointer"
                >
                  No
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                title="Eliminar recurso"
                className="rounded-xl bg-white border border-[#E6E2D8] hover:bg-[#FAD4C0] hover:text-[#7C2D12] px-2.5 py-1.5 text-xs font-bold text-[#5C5A55] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white border border-[#E6E2D8] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {resource.url && (
          <a
            href={resource.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white border border-[#E6E2D8] hover:border-[#141413] px-3 py-2 text-xs font-bold text-[#3B82F6]"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="truncate max-w-md">{resource.url}</span>
          </a>
        )}

        <AnimatePresence mode="wait">
        {editing ? (
          <motion.form
            key={`resource-edit-${resource.id}`}
            variants={EXPAND_PANEL_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            onSubmit={handleSaveEdit}
            className="space-y-3 rounded-2xl bg-white border border-[#E6E2D8] p-4"
          >
            <input
              type="text"
              required
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              className="w-full rounded-xl border border-[#E6E2D8] px-3 py-2 text-sm font-bold"
            />
            <div className="flex flex-wrap gap-1.5">
              {resourceCategories.map((cat) => {
                const active = draftCats.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() =>
                      setDraftCats((prev) =>
                        prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
                      )
                    }
                    className={`rounded-full px-2.5 py-1 text-[10px] font-bold border cursor-pointer ${
                      active
                        ? "bg-[#141413] text-white border-[#141413]"
                        : "bg-[#FAF8F3] text-[#5C5A55] border-[#E6E2D8]"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
            <textarea
              rows={10}
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
              placeholder="Escribí el procedimiento, links o rutas \\Servidor\carpeta..."
              className="w-full rounded-xl border border-[#E6E2D8] p-3 text-xs leading-relaxed font-mono"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-full border border-[#E6E2D8] px-3.5 py-1.5 text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-full bg-[#141413] text-white px-4 py-1.5 text-xs font-bold cursor-pointer"
              >
                Guardar cambios
              </button>
            </div>
          </motion.form>
        ) : (
          <motion.div
            key={`resource-read-${resource.id}`}
            variants={EXPAND_PANEL_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            className="rounded-2xl bg-white border border-[#E6E2D8] p-4 space-y-2"
          >
            {resource.description && (
              <p className="text-xs font-semibold text-[#5C5A55]">
                {resource.description}
              </p>
            )}
            {resource.content && (
              <div className="pt-2 border-t border-[#E6E2D8]">
                <ChatMessageBody text={resource.content} onToast={setToast} />
              </div>
            )}
            <UncPathChips text={`${resource.description ?? ""}\n${resource.content ?? ""}`} className="pt-1" />
            {toast && <p className="text-[11px] font-semibold text-[#14532D]">{toast}</p>}
          </motion.div>
        )}
        </AnimatePresence>

        {/* Acuse de lectura compartido (Dar OK) */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white border border-[#E6E2D8] px-4 py-2.5">
          <div className="min-w-0 text-[11px] text-[#5C5A55]">
            {acks.length === 0 ? (
              <span>Todavía nadie marcó OK en este recurso.</span>
            ) : (
              <span>
                <strong className="font-bold text-[#141413]">Leído ({acks.length}):</strong>{" "}
                {acks.map(([, name]) => name).join(", ")}
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={myAcked}
            onClick={() => void handleGiveOk()}
            className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-colors ${
              myAcked
                ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-800 cursor-default"
                : "border-[#E6E2D8] bg-[#FAF8F3] text-[#141413] hover:border-[#141413] cursor-pointer"
            }`}
          >
            <Check className="size-3.5" />
            {myAcked ? "OK dado" : "Dar OK"}
          </button>
        </div>

        {/* Conversación agrupada automáticamente por día y hora (con filtro Todo / Comentarios / OKs) */}
        <div className="rounded-2xl bg-white border border-[#E6E2D8] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55]">
              Conversación ({chatComments.length})
            </h3>
            <div className="flex items-center gap-1" role="group" aria-label="Filtrar conversación">
              {(
                [
                  ["all", "Todo"],
                  ["comments", "Comentarios"],
                  ["acks", `OKs (${acks.length})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={threadFilter === id}
                  onClick={() => setThreadFilter(id)}
                  className={`cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-bold transition-colors ${
                    threadFilter === id
                      ? "border-[#141413] bg-[#141413] text-white"
                      : "border-[#E6E2D8] bg-[#FAF8F3] text-[#5C5A55] hover:text-[#141413]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            {threadFilter === "acks" ? (
              acks.length === 0 ? (
                <p className="text-xs text-[#9A968E]">Todavía nadie marcó OK.</p>
              ) : (
                acks.map(([uid, name]) => (
                  <div
                    key={uid}
                    className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11px] font-bold text-emerald-800"
                  >
                    <Check className="size-3.5" />
                    <span>{name} marcó lectura OK</span>
                  </div>
                ))
              )
            ) : chatComments.length === 0 ? (
              <p className="text-xs text-[#9A968E]">
                Todavía no hay comentarios en esta entrada.
              </p>
            ) : (
              chatComments.map((c, idx) => {
                const author = members.find((m) => m.id === c.authorId);
                const dayLabel = formatDayHeader(c.createdAt);
                const prevDayLabel =
                  idx > 0 ? formatDayHeader(chatComments[idx - 1]!.createdAt) : null;
                const showDayDivider = dayLabel !== prevDayLabel;
                const timeStr = (() => {
                  const d = new Date(c.createdAt);
                  return Number.isNaN(d.getTime())
                    ? ""
                    : d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
                })();
                return (
                  <React.Fragment key={c.id}>
                    {showDayDivider ? (
                      <div className="flex items-center gap-2 pt-1">
                        <span className="h-px flex-1 bg-[#E6E2D8]" />
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#9A968E]">
                          {dayLabel}
                        </span>
                        <span className="h-px flex-1 bg-[#E6E2D8]" />
                      </div>
                    ) : null}
                    <div className="rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] p-2.5">
                      <div className="flex items-center justify-between gap-2 mb-0.5">
                        <p className="text-[11px] font-bold text-[#141413]">
                          {author?.name ?? "Equipo"}
                        </p>
                        {timeStr ? (
                          <span className="font-mono text-[10px] text-[#9A968E] tabular-nums">
                            {timeStr}
                          </span>
                        ) : null}
                      </div>
                      <ChatMessageBody text={c.body} onToast={setToast} />
                    </div>
                  </React.Fragment>
                );
              })
            )}
            {threadFilter === "all" && acks.length > 0 ? (
              <p className="pt-1 text-[10.5px] font-semibold text-emerald-700">
                ✓ OK confirmado por: {acks.map(([, n]) => n).join(", ")}
              </p>
            ) : null}
          </div>
          <form onSubmit={handleSendComment} className="flex gap-2">
            <input
              type="text"
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
              placeholder="Sumá contexto o hacé una pregunta..."
              className="min-w-0 flex-1 rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="shrink-0 rounded-xl bg-[#141413] text-white px-3 py-2 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Send className="w-3 h-3" /> Publicar
            </button>
          </form>
          {commentError && (
            <p className="text-[11px] font-semibold text-[#7C2D12]">{commentError}</p>
          )}
        </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
