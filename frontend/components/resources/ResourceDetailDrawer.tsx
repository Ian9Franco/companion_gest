"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarPlus, ExternalLink, Pin, Send, Trash2, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { DRAWER_PANEL_VARIANTS, EXPAND_PANEL_VARIANTS } from "@/lib/motion/presets";
import { trackButtonEdge } from "@/lib/trackButtonEdge";
import { ResourceComment, ResourceItem } from "@/lib/types";
import { getSupabaseClient } from "@/lib/supabase/client";
import { ensureRealtimeAuth } from "@/lib/supabase/teamRealtime";
import {
  fetchResourceComments,
  insertResourceComment,
} from "@/lib/supabase/roadmapSync";
import { ChatMessageBody } from "@/components/team/ChatMessageBody";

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
  const [commentBody, setCommentBody] = useState("");
  const [commentError, setCommentError] = useState("");
  const [toast, setToast] = useState("");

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

  const insertTodayStamp = () => {
    const today = new Date().toISOString().slice(0, 10);
    const who = currentUser?.name ?? "Equipo";
    setDraftContent((prev) => `${prev ? `${prev}\n` : ""}${today} [${who}] `);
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

  return (
    <AnimatePresence>
      {resource && (
        <motion.div
          key="resource-drawer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[75] bg-black/35 backdrop-blur-[2px] flex justify-end"
          onClick={onClose}
        >
          <motion.div
            key={`resource-drawer-${resource.id}`}
            data-open
            variants={DRAWER_PANEL_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            onClick={(e) => e.stopPropagation()}
            onPointerMove={trackButtonEdge}
            className="relative w-full max-w-2xl h-full overflow-y-auto overflow-x-hidden rounded-l-2xl bg-[#FAF8F3] border-l border-[#E6E2D8] p-5 space-y-5 shadow-2xl task-detail-card ui-edge-light [--task-detail-radius:1rem]"
          >
        <div className="flex items-start justify-between gap-3 border-b border-[#E6E2D8] pb-3">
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
            <div className="flex justify-end">
              <button
                type="button"
                onClick={insertTodayStamp}
                className="inline-flex items-center gap-1 rounded-lg bg-[#FAF8F3] border border-[#E6E2D8] px-2.5 py-1 text-[11px] font-bold text-[#5C5A55] hover:text-[#141413] cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5" /> Insertar fecha
              </button>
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
            {toast && <p className="text-[11px] font-semibold text-[#14532D]">{toast}</p>}
          </motion.div>
        )}
        </AnimatePresence>

        {/* Conversación */}
        <div className="rounded-2xl bg-white border border-[#E6E2D8] p-4 space-y-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#5C5A55]">
            Conversación ({comments.length})
          </h3>
          <div className="space-y-2">
            {comments.length === 0 ? (
              <p className="text-xs text-[#9A968E]">
                Todavía no hay comentarios en esta entrada.
              </p>
            ) : (
              comments.map((c) => {
                const author = members.find((m) => m.id === c.authorId);
                return (
                  <div
                    key={c.id}
                    className="rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] p-2.5"
                  >
                    <p className="text-[11px] font-bold text-[#141413]">
                      {author?.name ?? "Equipo"}
                    </p>
                    <ChatMessageBody text={c.body} onToast={setToast} />
                  </div>
                );
              })
            )}
          </div>
          <form onSubmit={handleSendComment} className="flex gap-2">
            <input
              type="text"
              value={commentBody}
              onChange={(e) => setCommentBody(e.target.value)}
              placeholder="Sumá contexto o hacé una pregunta..."
              className="flex-1 rounded-xl border border-[#E6E2D8] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="rounded-xl bg-[#141413] text-white px-3 py-2 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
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
    </AnimatePresence>
  );
}
