"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { AtSign, MessageCircle, Video, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { NotificationItem } from "@/lib/types";

const AUTO_DISMISS_MS = 6500;

function isChatMentionOrDm(n: NotificationItem): boolean {
  if (n.read) return false;
  const titleLower = n.title.toLowerCase();
  if (titleLower.includes("mensaje directo")) return true;
  if (titleLower.includes("mencion") || titleLower.includes("meet")) return true;
  if (n.kind === "team_message" && (n.href.startsWith("/team") || n.body.includes("@"))) {
    return true;
  }
  return false;
}

/**
 * Popup flotante en el header para nuevas menciones en chats o mensajes directos.
 * Usa una animación propia (caída suave con desenfoque a nítido desde arriba),
 * distinta a las animaciones de mensajes enviados y recibidos del chat.
 */
export function HeaderMentionToast() {
  const { notifications, currentUserId, hydrated, markNotificationRead } = useAppStore();
  const [activeToast, setActiveToast] = useState<NotificationItem | null>(null);
  const [mounted, setMounted] = useState(false);
  const seededRef = useRef(false);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setMounted(true), 0);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!hydrated) return;

    const mine = notifications.filter(
      (n) => !currentUserId || n.recipientId === currentUserId
    );

    if (!seededRef.current) {
      seededRef.current = true;
      for (const n of mine) seenIdsRef.current.add(n.id);
      return;
    }

    const incoming = mine.find(
      (n) => !seenIdsRef.current.has(n.id) && isChatMentionOrDm(n)
    );
    for (const n of mine) seenIdsRef.current.add(n.id);

    if (!incoming) return;

    setActiveToast(incoming);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setActiveToast((current) => (current?.id === incoming.id ? null : current));
    }, AUTO_DISMISS_MS);
  }, [notifications, currentUserId, hydrated]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const isDm = Boolean(activeToast?.title.toLowerCase().includes("mensaje directo"));
  const isMeet = Boolean(activeToast?.title.toLowerCase().includes("meet"));

  const toastLayer = (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-[max(0.75rem,env(safe-area-inset-top))] z-[90] flex justify-center px-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))]"
    >
      <AnimatePresence mode="wait">
        {activeToast && (
          <motion.div
            key={activeToast.id}
            initial={{ opacity: 0, y: -22, scale: 0.92, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -14, scale: 0.95, filter: "blur(4px)" }}
            transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
            className="keep-light pointer-events-auto flex w-full max-w-md items-start gap-2.5 rounded-2xl border border-[#E6E2D8] bg-white/95 backdrop-blur-xl px-3.5 py-2.5 shadow-[0_18px_40px_-12px_rgba(20,20,19,0.28)]"
          >
            <span
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                isMeet
                  ? "bg-[#DCFCE7] text-[#14532D]"
                  : isDm
                    ? "ui-accent-soft"
                    : "bg-[#FCE694] text-[#452E04]"
              }`}
            >
              {isMeet ? (
                <Video className="w-4 h-4" />
              ) : isDm ? (
                <MessageCircle className="w-4 h-4" />
              ) : (
                <AtSign className="w-4 h-4" />
              )}
            </span>

            <Link
              href={activeToast.href}
              onClick={() => {
                markNotificationRead(activeToast.id);
                setActiveToast(null);
              }}
              className="min-w-0 flex-1 text-left"
            >
              <div className="flex items-center gap-1.5">
                <span className="rounded-md bg-[#FAF8F3] border border-[#E6E2D8] px-1.5 py-0.2 text-[9px] font-extrabold uppercase tracking-wider text-[#5C5A55]">
                  {isMeet ? "Meet" : isDm ? "Mensaje directo" : "Mención"}
                </span>
                <p className="truncate text-xs font-bold text-[#141413]">
                  {activeToast.title}
                </p>
              </div>
              <p className="mt-0.5 line-clamp-2 text-[11px] text-[#5C5A55]">
                {activeToast.body}
              </p>
            </Link>

            <button
              type="button"
              aria-label="Cerrar aviso"
              onClick={() => setActiveToast(null)}
              className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[#9A968E] hover:bg-[#FAF8F3] hover:text-[#141413] cursor-pointer transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(toastLayer, document.body);
}
