"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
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
  const [notifTab, setNotifTab] = useState<"all" | "mentions">("all");
  const [panelStyle, setPanelStyle] = useState<React.CSSProperties>({});
  const [hasOpened, setHasOpened] = useState(false);

  // Las notificaciones leídas se ocultan automáticamente para mantener el centro limpio
  const myNotifs = notifications.filter(
    (n) => !n.read && (!currentUserId || n.recipientId === currentUserId)
  );
  const mentionNotifs = myNotifs.filter(
    (n) =>
      n.kind === "team_message" ||
      n.body.includes("@") ||
      n.title.toLowerCase().includes("mencion") ||
      n.title.toLowerCase().includes("comentó")
  );
  const visibleNotifs = notifTab === "mentions" ? mentionNotifs : myNotifs;
  const unread = myNotifs.length;
  const unreadMentions = mentionNotifs.length;
  const hint = typeof window !== "undefined" ? iosPushHint() : "";
  const [hasSubscription, setHasSubscription] = useState(false);
  const [pushError, setPushError] = useState("");
  const bellRef = React.useRef<HTMLButtonElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);

  const syncPanelPosition = () => {
    const rect = bellRef.current?.getBoundingClientRect();
    if (!rect) return;
    const isLg = typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches;
    if (isLg) {
      const width = 384;
      const left = Math.min(
        Math.max(12, rect.right - width),
        window.innerWidth - width - 12
      );
      setPanelStyle({
        position: "fixed",
        top: rect.bottom + 8,
        left,
        width,
        maxHeight: `min(70vh, 32rem)`,
        zIndex: 200,
      });
    } else {
      setPanelStyle({
        position: "fixed",
        top: rect.bottom + 8,
        left: "max(0.75rem, env(safe-area-inset-left))",
        right: "max(0.75rem, env(safe-area-inset-right))",
        maxHeight: "min(70dvh, 32rem)",
        zIndex: 200,
      });
    }
  };

  useEffect(() => {
    if (!open) return;
    syncPanelPosition();
    const onLayout = () => syncPanelPosition();
    window.addEventListener("resize", onLayout);
    window.addEventListener("scroll", onLayout, true);
    return () => {
      window.removeEventListener("resize", onLayout);
      window.removeEventListener("scroll", onLayout, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (bellRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      queueMicrotask(() => setOpen(false));
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (!cancelled) setHasSubscription(Boolean(subscription));
    })();
    return () => {
      cancelled = true;
    };
  }, [open, pushPermission]);

  useEffect(() => {
    const nav = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (unread > 0) void nav.setAppBadge?.(unread);
    else void nav.clearAppBadge?.();
  }, [unread]);

  const panel = (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={panelRef}
          initial={{ opacity: 0, y: 8, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 6, scale: 0.97 }}
          transition={MOTION_SPRINGS.snappy}
          style={panelStyle}
          className="notification-surface overflow-y-auto rounded-[22px] bg-white border border-[#E6E2D8] p-4 shadow-[var(--shadow-float)] space-y-3"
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

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#FAF8F3] border border-[#E6E2D8] p-1">
            <button
              type="button"
              onClick={() => setNotifTab("all")}
              className={`rounded-lg py-1.5 text-[11px] font-bold cursor-pointer transition-colors ${
                notifTab === "all"
                  ? "bg-[#141413] text-white"
                  : "text-[#5C5A55] hover:text-[#141413]"
              }`}
            >
              Todas ({unread})
            </button>
            <button
              type="button"
              onClick={() => setNotifTab("mentions")}
              className={`rounded-lg py-1.5 text-[11px] font-bold cursor-pointer transition-colors ${
                notifTab === "mentions"
                  ? "bg-[#141413] text-white"
                  : "text-[#5C5A55] hover:text-[#141413]"
              }`}
            >
              @ Menciones ({unreadMentions})
            </button>
          </div>

          {pushPermission === "granted" && hasSubscription && (
            <p className="rounded-2xl bg-[#DCFCE7] px-3 py-2.5 text-xs font-semibold text-[#14532D]">
              Avisos del sistema activos en este dispositivo.
            </p>
          )}
          {pushPermission === "denied" && (
            <p className="rounded-2xl bg-[#FAD4C0] px-3 py-2.5 text-xs font-semibold text-[#7C2D12]">
              Las notificaciones están bloqueadas. En el iPhone: Ajustes, Notificaciones, Palo Alto.
            </p>
          )}
          {pushPermission !== "unsupported" && pushPermission !== "denied" && !(pushPermission === "granted" && hasSubscription) && (
            <button
              type="button"
              onClick={() => {
                setPushError("");
                void requestPushPermission().then(async (error) => {
                  if (error) {
                    setPushError(error);
                    return;
                  }
                  if (!("serviceWorker" in navigator)) return;
                  const registration = await navigator.serviceWorker.ready;
                  const subscription = await registration.pushManager.getSubscription();
                  setHasSubscription(Boolean(subscription));
                });
              }}
              className="w-full min-h-11 flex items-center justify-between gap-2 rounded-2xl bg-[#FCE694] px-3 py-2.5 text-left text-sm font-bold text-[#452E04] hover:opacity-90 cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5">
                <BellRing className="w-4 h-4" />
                Activar notificaciones
              </span>
            </button>
          )}
          {pushError && <p className="text-[11px] font-semibold text-[#7C2D12]">{pushError}</p>}
          {hint && pushPermission !== "unsupported" && pushPermission !== "granted" && (
            <p className="text-[11px] text-[#5C5A55]">{hint}</p>
          )}

          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            <AnimatePresence mode="popLayout">
              {visibleNotifs.length === 0 ? (
                <motion.p
                  key="empty-notifs"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-xs text-[#9A968E] py-4 text-center"
                >
                  {notifTab === "mentions"
                    ? "No tenés menciones ni comentarios pendientes."
                    : "Todo al día · Sin notificaciones pendientes."}
                </motion.p>
              ) : (
                visibleNotifs.map((n) => (
                  <motion.div
                    key={n.id}
                    layout
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: 24, scale: 0.95 }}
                    transition={MOTION_SPRINGS.snappy}
                  >
                    <Link
                      href={n.href}
                      onClick={() => {
                        markNotificationRead(n.id);
                        setOpen(false);
                      }}
                      className="block rounded-2xl p-3 border transition-colors bg-[var(--ui-accent-soft)] border-[var(--ui-accent-border)] hover:bg-[var(--ui-accent-hover)]"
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
                  </motion.div>
                ))
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <div className="relative shrink-0">
      <button
        ref={bellRef}
        type="button"
        onClick={() => {
          syncPanelPosition();
          setHasOpened(true);
          setOpen((o) => !o);
        }}
        title="Centro de notificaciones"
        aria-label={unread ? `Notificaciones sin leer: ${unread}` : "Centro de notificaciones"}
        aria-expanded={open}
        className="relative shrink-0 min-w-10 min-h-10 w-10 h-10 max-lg:touch-manipulation rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer overflow-hidden"
      >
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-0.5 right-0.5 z-[1] min-w-4 h-4 rounded-full ui-accent px-0.5 text-[10px] font-bold flex items-center justify-center tabular-nums pointer-events-none ring-2 ring-[var(--bg-surface)]"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {hasOpened ? createPortal(panel, document.body) : null}
    </div>
  );
}