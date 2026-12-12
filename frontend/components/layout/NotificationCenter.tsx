"use client";

import React, { useEffect, useState } from "react";
import { iosPushHint } from "@/lib/push/register";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, BellRing, CheckCheck } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { MOTION_SPRINGS } from "@/lib/motion/presets";

/**
 * Centro de Notificaciones + activación de notificaciones Web Push (PWA móvil/desktop).
 */
export function NotificationCenter() {
  const {
    notifications,
    currentUserId,
    markNotificationRead,
    markAllNotificationsRead,
    pushPermission,
    requestPushPermission,
  } = useAppStore();
  const [open, setOpen] = useState(false);

  const myNotifs = notifications.filter(
    (n) => !currentUserId || n.recipientId === currentUserId
  );
  const unread = myNotifs.filter((n) => !n.read).length;
  const hint = typeof window !== "undefined" ? iosPushHint() : "";

  useEffect(() => {
    const nav = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (unread > 0) void nav.setAppBadge?.(unread);
    else void nav.clearAppBadge?.();
  }, [unread]);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        title="Centro de notificaciones"
        className="relative w-9 h-9 rounded-full bg-white border border-[#E6E2D8] flex items-center justify-center text-[#141413] hover:border-[#141413] transition-colors cursor-pointer"
      >
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-[#EC4899] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
            {unread}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={MOTION_SPRINGS.snappy}
            className="absolute right-0 mt-2 w-80 sm:w-96 rounded-[22px] bg-white border border-[#E6E2D8] p-4 shadow-[var(--shadow-float)] z-50 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#141413]">
                Notificaciones ({unread})
              </h3>
              {unread > 0 && (
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5C5A55] hover:text-[#141413] cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" /> Marcar leídas
                </button>
              )}
            </div>

            {/* Banner PWA Push */}
            {pushPermission !== "granted" && pushPermission !== "unsupported" && (
              <button
                type="button"
                onClick={requestPushPermission}
                className="w-full flex items-center justify-between gap-2 rounded-2xl bg-[#FCE694] px-3 py-2 text-left text-xs font-bold text-[#452E04] hover:opacity-90 cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <BellRing className="w-3.5 h-3.5" />
                  Activar notificaciones en este dispositivo
                </span>
                <span className="rounded-full bg-white/85 px-2 py-0.5 text-[10px]">
                  Activar
                </span>
              </button>
            )}
            {hint && pushPermission !== "unsupported" && (
              <p className="text-[11px] text-[#5C5A55]">{hint}</p>
            )}

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {myNotifs.length === 0 ? (
                <p className="text-xs text-[#9A968E] py-4 text-center">
                  No tienes notificaciones nuevas.
                </p>
              ) : (
                myNotifs.map((n) => (
                  <Link
                    key={n.id}
                    href={n.href}
                    onClick={() => {
                      markNotificationRead(n.id);
                      setOpen(false);
                    }}
                    className={`block rounded-2xl p-3 border transition-colors ${
                      n.read
                        ? "bg-[#FAF8F3]/60 border-[#E6E2D8]"
                        : "bg-[#F6C8E4]/25 border-[#E5A7CD]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#141413]">
                        {n.title}
                      </span>
                      <span className="text-[10px] text-[#9A968E]">
                        {n.createdAt}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#5C5A55] mt-0.5 line-clamp-2">
                      {n.body}
                    </p>
                  </Link>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
