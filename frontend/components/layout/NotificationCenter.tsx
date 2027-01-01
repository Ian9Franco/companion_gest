"use client";

import React, { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { iosPushHint } from "@/lib/push/register";
import { getSupabaseClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, BellRing, Check, CheckCheck, GitCommitHorizontal, Loader2, X } from "lucide-react";
import {
  loadNotifSeenState,
  saveNotifSeenState,
  type NotifSeenState,
} from "@/lib/notifications/seenState";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import { useAppStore } from "@/lib/store";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import {
  ISLAND_NOTIFICATIONS_OPENED_EVENT,
  ISLAND_OPEN_NOTIFICATIONS_EVENT,
} from "@/lib/dynamicIsland/islandConstants";
import { useMetaAdsHeaderQuickView } from "@/lib/meta/useMetaAdsHeaderQuickView";
import {
  CHANGE_KIND_META,
  ENTITY_LEVEL_LABEL,
  formatArtTime,
} from "@/lib/meta/changeFormat";
import { getMetaChangeEventIso } from "@/lib/meta/structureChangeSort";
import { MetaChangeAdsManagerButton } from "@/components/meta/MetaChangeAdsContext";
import { isAgentAuthor } from "@/components/clients/ClientExportModal";
import { FluidDrawer } from "@/components/ui/FluidDrawer";

type NotifCategory = "all" | "mentions" | "meta" | "tasks" | "git";

function formatNotificationBody(raw: string): string {
  const hasImg = /!\s*\[img\]/i.test(raw) || /cdninstagram\.com/i.test(raw);
  const hasGif = /!\s*\[gif\]/i.test(raw) || /giphy\.com/i.test(raw);
  const cleaned = raw
    .replace(/!\s*\[[^\]]*\]\([^)]*\)/gi, "")
    .replace(/https?:\/\/(?:media\d*\.)?giphy\.com\/[^\s)]+/gi, "")
    .replace(/https?:\/\/(?:www\.)?instagram\.com\/(?:p|reel|stories)\/[^\s)]+/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const prefix = hasGif ? "GIF" : hasImg ? "Imagen" : "";
  if (prefix && cleaned) return `${prefix} · ${cleaned}`.slice(0, 140);
  if (prefix) return prefix;
  return raw;
}

function isRealMention(n: { title: string; body: string; kind?: string }): boolean {
  const titleLower = n.title.toLowerCase();
  return n.body.includes("@") || titleLower.includes("mencion") || titleLower.includes("mención");
}

function isPlainChatMessage(n: { title: string; body: string; href: string; kind?: string }): boolean {
  if (n.kind === "meet_invite") return false;
  if (isRealMention(n)) return false;
  const titleLower = n.title.toLowerCase();
  return (
    n.kind === "team_message" ||
    n.href.startsWith("/team") ||
    titleLower.includes("mensaje directo")
  );
}

function isTaskOrPlannerNotif(n: { title: string; body: string; href: string; kind?: string }): boolean {
  return !isRealMention(n) && !isPlainChatMessage(n);
}

/**
 * Centro de Notificaciones + activación de notificaciones Web Push (PWA móvil/desktop).
 */
export function NotificationCenter() {
  const {
    notifications,
    currentUserId,
    clients,
    markNotificationRead,
    markAllNotificationsRead,
    pushPermission,
    requestPushPermission,
  } = useAppStore();
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const [notifTab, setNotifTab] = useState<NotifCategory>("all");
  const [hasOpened, setHasOpened] = useState(false);
  const [gitExpanded, setGitExpanded] = useState(false);
  const [gitActor, setGitActor] = useState<"all" | "human" | "agent">("all");
  const [gitYear, setGitYear] = useState<string>("all");
  const [gitMonth, setGitMonth] = useState<string>("all");
  const [seenStateMap, setSeenStateMap] = useState<Record<string, NotifSeenState>>({});
  const seenKey = currentUserId ?? "__anon__";
  const seenState = useMemo(
    () => seenStateMap[seenKey] ?? loadNotifSeenState(currentUserId),
    [seenStateMap, seenKey, currentUserId],
  );
  const { rows: metaQuickView, loading: metaQuickViewLoading } = useMetaAdsHeaderQuickView(
    hasOpened || open,
  );

  const seenMetaSet = useMemo(() => new Set(seenState.metaIds), [seenState.metaIds]);
  const seenGitSet = useMemo(() => new Set(seenState.gitIds), [seenState.gitIds]);

  const markMetaSeen = (ids: string[]) => {
    if (ids.length === 0) return;
    setSeenStateMap((prev) => {
      const base = prev[seenKey] ?? loadNotifSeenState(currentUserId);
      const next = { ...base, metaIds: Array.from(new Set([...base.metaIds, ...ids])).slice(-300) };
      saveNotifSeenState(next, currentUserId);
      return { ...prev, [seenKey]: next };
    });
  };

  const markGitSeen = (ids: string[]) => {
    if (ids.length === 0) return;
    setSeenStateMap((prev) => {
      const base = prev[seenKey] ?? loadNotifSeenState(currentUserId);
      const next = { ...base, gitIds: Array.from(new Set([...base.gitIds, ...ids])).slice(-300) };
      saveNotifSeenState(next, currentUserId);
      return { ...prev, [seenKey]: next };
    });
  };

  // Las notificaciones leídas se ocultan automáticamente; el chat solo notifica si te mencionan
  const myNotifs = useMemo(
    () =>
      notifications.filter(
        (n) =>
          !n.read &&
          (!currentUserId || n.recipientId === currentUserId) &&
          !isPlainChatMessage(n),
      ),
    [notifications, currentUserId],
  );
  const mentionNotifs = useMemo(() => myNotifs.filter(isRealMention), [myNotifs]);
  const taskNotifs = useMemo(() => myNotifs.filter(isTaskOrPlannerNotif), [myNotifs]);

  // Historial Git unificado de todos los clientes, más nuevo a más viejo
  const gitEntries = useMemo(() => {
    const out: Array<{
      id: string;
      clientId: string;
      clientName: string;
      sectionLabel: string;
      authorName: string;
      createdAt: string;
      newText: string;
      previousText: string;
    }> = [];
    for (const c of clients) {
      const history =
        (c.dossier as { history?: Array<{ id: string; sectionLabel?: string; authorName?: string; createdAt?: string; newText?: string; previousText?: string }> } | undefined)
          ?.history ?? [];
      for (const h of history) {
        out.push({
          id: `${c.id}-${h.id}`,
          clientId: c.id,
          clientName: c.name,
          sectionLabel: h.sectionLabel ?? "Ficha",
          authorName: h.authorName ?? "Equipo",
          createdAt: h.createdAt ?? "",
          newText: h.newText ?? "",
          previousText: h.previousText ?? "",
        });
      }
    }
    out.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    return out;
  }, [clients]);

  const gitYears = useMemo(() => {
    const years = new Set<string>();
    for (const e of gitEntries) {
      const y = e.createdAt ? new Date(e.createdAt).getFullYear() : NaN;
      if (Number.isFinite(y)) years.add(String(y));
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [gitEntries]);

  const visibleGitEntries = useMemo(() => {
    const byActor = gitEntries.filter((e) => {
      if (gitActor === "all") return true;
      const isAgent = isAgentAuthor(e.authorName);
      return gitActor === "agent" ? isAgent : !isAgent;
    });
    if (!gitExpanded) return byActor.slice(0, 6);
    return byActor.filter((e) => {
      if (gitYear === "all" && gitMonth === "all") return true;
      const d = e.createdAt ? new Date(e.createdAt) : null;
      if (!d || Number.isNaN(d.getTime())) return false;
      if (gitYear !== "all" && String(d.getFullYear()) !== gitYear) return false;
      if (gitMonth !== "all" && String(d.getMonth() + 1) !== gitMonth) return false;
      return true;
    });
  }, [gitEntries, gitActor, gitExpanded, gitYear, gitMonth]);

  const sortedMetaQuickView = useMemo(() => {
    const clientIds = new Set(clients.map((c) => c.id));
    return [...metaQuickView]
      .filter((row) => clientIds.has(row.client_id))
      .sort((a, b) =>
        String(getMetaChangeEventIso(b) ?? "").localeCompare(
          String(getMetaChangeEventIso(a) ?? ""),
        ),
      );
  }, [metaQuickView, clients]);

  const visibleNotifs =
    notifTab === "mentions"
      ? mentionNotifs
      : notifTab === "tasks"
        ? taskNotifs
        : myNotifs;

  const unread = myNotifs.length;
  const unreadMentions = mentionNotifs.length;
  const unseenMetaCount = useMemo(
    () => sortedMetaQuickView.filter((row) => !seenMetaSet.has(row.id)).length,
    [sortedMetaQuickView, seenMetaSet],
  );
  const unseenGitCount = useMemo(
    () => gitEntries.filter((entry) => !seenGitSet.has(entry.id)).length,
    [gitEntries, seenGitSet],
  );

  // Marca como leídas automáticamente las notificaciones si el usuario navega manualmente a su destino
  useEffect(() => {
    if (!pathname || pathname === "/") return;
    const basePath = pathname.split("?")[0];
    for (const n of myNotifs) {
      const targetBase = (n.href || "").split("?")[0];
      if (targetBase && (basePath === targetBase || basePath.startsWith(`${targetBase}/`))) {
        markNotificationRead(n.id);
      }
    }
  }, [pathname, myNotifs, markNotificationRead]);

  const hint = typeof window !== "undefined" ? iosPushHint() : "";
  const [hasSubscription, setHasSubscription] = useState(false);
  const [hasDbSubscription, setHasDbSubscription] = useState(false);
  const [pushError, setPushError] = useState("");
  const [pushTestPending, setPushTestPending] = useState(false);

  useEffect(() => {
    const onOpenFromIsland = () => {
      setHasOpened(true);
      setOpen(true);
    };
    window.addEventListener(ISLAND_OPEN_NOTIFICATIONS_EVENT, onOpenFromIsland);
    return () => {
      window.removeEventListener(ISLAND_OPEN_NOTIFICATIONS_EVENT, onOpenFromIsland);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    window.dispatchEvent(new Event(ISLAND_NOTIFICATIONS_OPENED_EVENT));
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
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
      if (!subscription || !currentUserId || !isSupabaseConfigured()) {
        if (!cancelled) setHasDbSubscription(false);
        return;
      }
      const supabase = getSupabaseClient();
      if (!supabase) {
        if (!cancelled) setHasDbSubscription(false);
        return;
      }
      const { data } = await supabase
        .from("push_subscriptions")
        .select("id")
        .eq("user_id", currentUserId)
        .eq("endpoint", subscription.endpoint)
        .maybeSingle();
      if (!cancelled) setHasDbSubscription(Boolean(data?.id));
    })();
    return () => {
      cancelled = true;
    };
  }, [open, pushPermission, currentUserId]);

  const pushFullyActive =
    pushPermission === "granted" && hasSubscription && hasDbSubscription;

  useEffect(() => {
    const nav = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (unread > 0) void nav.setAppBadge?.(unread);
    else void nav.clearAppBadge?.();
  }, [unread]);

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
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

      <FluidDrawer
        open={open}
        onClose={() => setOpen(false)}
        ariaLabel="Centro de notificaciones"
        closeAriaLabel="Cerrar notificaciones"
        maxWidthClassName="sm:max-w-md"
        panelClassName="notification-surface bg-white"
        zIndexClassName="z-[120]"
        dataAttributes={{ "data-notification-drawer": "" }}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-[#E6E2D8] pb-3.5">
          <h3 className="font-editorial text-lg font-bold text-[#141413]">
            Notificaciones ({unread})
          </h3>
          <div className="flex items-center gap-2">
            {(unread > 0 || unseenMetaCount > 0 || unseenGitCount > 0) && (
              <button
                type="button"
                onClick={() => {
                  if (notifTab === "meta") {
                    markMetaSeen(sortedMetaQuickView.map((r) => r.id));
                  } else if (notifTab === "git") {
                    markGitSeen(gitEntries.map((e) => e.id));
                  } else {
                    markAllNotificationsRead();
                  }
                }}
                className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-[#5C5A55] hover:text-[#141413]"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Marcar leídas
              </button>
            )}
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar notificaciones"
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[#E6E2D8] bg-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 flex-col space-y-2.5 overflow-hidden pt-3">

          {/* Categorías sin scroll horizontal */}
          <div className="flex shrink-0 flex-wrap gap-1.5 pb-1">
            {(
              [
                ["all", "Todas", unread],
                ["mentions", "@ Menciones", unreadMentions],
                ["tasks", "Tareas & Plan", taskNotifs.length],
                ["meta", "Meta Ads", unseenMetaCount],
                ["git", "Git", unseenGitCount],
              ] as const
            ).map(([id, label, count]) => {
              const active = notifTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setNotifTab(id)}
                  className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors ${
                    active
                      ? "bg-[var(--text-primary)] text-[var(--bg-surface)] border-transparent"
                      : "bg-[var(--bg-canvas)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <span>{label}</span>
                  <span className={`tabular-nums text-[10px] ${active ? "opacity-80" : "opacity-60"}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {pushFullyActive && (
            <div className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              <span>Push activo en este dispositivo</span>
              {isSupabaseConfigured() && currentUserId && (
                <button
                  type="button"
                  disabled={pushTestPending}
                  onClick={() => {
                    setPushError("");
                    setPushTestPending(true);
                    void (async () => {
                      const supabase = getSupabaseClient();
                      if (!supabase) {
                        setPushError("Sin conexión con la base.");
                        setPushTestPending(false);
                        return;
                      }
                      const { error } = await supabase.rpc("send_push_test");
                      if (error) setPushError(error.message);
                      else setPushError("");
                      setPushTestPending(false);
                    })();
                  }}
                  className="shrink-0 underline cursor-pointer disabled:opacity-50"
                >
                  {pushTestPending ? "Enviando…" : "Probar"}
                </button>
              )}
            </div>
          )}
          {pushPermission === "granted" && !pushFullyActive && (
            <p className="rounded-2xl bg-[#FEF9C3] px-3 py-2.5 text-xs font-semibold text-[#713F12]">
              {hasSubscription && !hasDbSubscription
                ? "Este dispositivo no quedó registrado en el servidor. Tocá Activar notificaciones para sincronizar."
                : "El permiso está concedido pero falta activar los avisos en este dispositivo."}
            </p>
          )}
          {pushPermission === "denied" && (
            <p className="rounded-2xl bg-[#FAD4C0] px-3 py-2.5 text-xs font-semibold text-[#7C2D12]">
              Las notificaciones están bloqueadas. En el iPhone: Ajustes, Notificaciones, Palo Alto.
            </p>
          )}
          {pushPermission !== "unsupported" && pushPermission !== "denied" && !pushFullyActive && (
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
                  if (subscription && currentUserId && isSupabaseConfigured()) {
                    const supabase = getSupabaseClient();
                    if (supabase) {
                      const { data } = await supabase
                        .from("push_subscriptions")
                        .select("id")
                        .eq("user_id", currentUserId)
                        .eq("endpoint", subscription.endpoint)
                        .maybeSingle();
                      setHasDbSubscription(Boolean(data?.id));
                    }
                  }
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
          {pushError && <p className="text-[11px] font-semibold text-rose-500">{pushError}</p>}
          {hint && pushPermission !== "unsupported" && !pushFullyActive && (
            <p className="text-[11px] text-[var(--text-muted)]">{hint}</p>
          )}

          {/* Lista unificada según categoría seleccionada */}
          <motion.div layout className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain pr-1 pb-2">
            {notifTab === "meta" ? (
              metaQuickViewLoading && sortedMetaQuickView.length === 0 ? (
                <p className="flex items-center justify-center gap-2 text-xs text-[var(--text-muted)] py-6">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Cargando cambios de Meta...
                </p>
              ) : sortedMetaQuickView.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                  Sin cambios de Meta hoy.
                </p>
              ) : (
                sortedMetaQuickView.map((row) => {
                  const client = clients.find((c) => c.id === row.client_id);
                  const kindMeta = CHANGE_KIND_META[row.change_kind];
                  const timeStr = formatArtTime(getMetaChangeEventIso(row));
                  const isSeen = seenMetaSet.has(row.id);
                  return (
                    <div
                      key={row.id}
                      {...edgeLightProps()}
                      className={`ui-edge-light rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 transition-all hover:border-[var(--border-strong)] ${
                        isSeen ? "opacity-60" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/clients/${row.client_id}?${new URLSearchParams({
                            tab: "marketing",
                            metaChangeId: row.id,
                            metaEntityName: row.entity_name,
                            metaEntityLevel: row.entity_level,
                            metaChangeKind: row.change_kind,
                          }).toString()}`}
                          onClick={() => {
                            markMetaSeen([row.id]);
                            setOpen(false);
                            window.setTimeout(() => {
                              window.dispatchEvent(
                                new CustomEvent("companion:meta-highlight-entity", {
                                  detail: {
                                    changeId: row.id,
                                    entityName: row.entity_name,
                                    entityLevel: row.entity_level,
                                    changeKind: row.change_kind,
                                  },
                                }),
                              );
                            }, 180);
                          }}
                          className="min-w-0 flex-1 hover:opacity-90"
                        >
                          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                            <span
                              className={`keep-light rounded-full border px-1.5 py-px text-[9px] font-bold ${kindMeta.badgeClass}`}
                            >
                              {kindMeta.label}
                            </span>
                            {isSeen && (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-[var(--text-muted)]">
                                <Check className="size-2.5" />
                                Visto
                              </span>
                            )}
                            <span className="text-[11px] font-bold text-[var(--text-primary)] truncate">
                              {client?.name ?? "Cliente"} · {ENTITY_LEVEL_LABEL[row.entity_level]}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--text-secondary)] mt-1 line-clamp-2">
                            {row.entity_name}
                            {timeStr ? ` · ${timeStr}` : ""}
                          </p>
                        </Link>
                        <MetaChangeAdsManagerButton
                          clients={clients}
                          clientId={row.client_id}
                          row={row}
                        />
                      </div>
                    </div>
                  );
                })
              )
            ) : notifTab === "git" ? (
              gitEntries.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-6 text-center">
                  Todavía no hay cambios Git registrados en clientes.
                </p>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 px-0.5">
                    <div className="flex items-center gap-1" role="group" aria-label="Filtrar por autor">
                      {(
                        [
                          ["all", "Todos"],
                          ["human", "Humanos"],
                          ["agent", "Agentes"],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={gitActor === id}
                          onClick={() => setGitActor(id)}
                          className={`cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-bold transition-colors ${
                            gitActor === id
                              ? "border-transparent bg-[var(--text-primary)] text-[var(--bg-surface)]"
                              : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setGitExpanded((v) => !v)}
                      className="cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[10px] font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)]"
                    >
                      {gitExpanded ? "Ver solo últimos" : "Ver historial completo"}
                    </button>
                  </div>

                  {gitExpanded ? (
                    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-2">
                      <select
                        aria-label="Filtrar historial por año"
                        value={gitYear}
                        onChange={(e) => setGitYear(e.target.value)}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-bold text-[var(--text-primary)]"
                      >
                        <option value="all">Todos los años</option>
                        {gitYears.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Filtrar historial por mes"
                        value={gitMonth}
                        onChange={(e) => setGitMonth(e.target.value)}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-bold text-[var(--text-primary)]"
                      >
                        <option value="all">Todos los meses</option>
                        {[
                          "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
                          "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
                        ].map((label, idx) => (
                          <option key={label} value={String(idx + 1)}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : null}

                  {visibleGitEntries.length === 0 ? (
                    <p className="py-5 text-center text-[11px] text-[var(--text-muted)]">
                      Sin cambios registrados en ese mes/año.
                    </p>
                  ) : (
                    visibleGitEntries.map((entry) => {
                      const isSeen = seenGitSet.has(entry.id);
                      return (
                        <Link
                          key={entry.id}
                          href={`/clients/${entry.clientId}`}
                          onClick={() => {
                            markGitSeen([entry.id]);
                            setOpen(false);
                          }}
                          {...edgeLightProps()}
                          className={`ui-edge-light block rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 transition-all hover:border-[var(--border-strong)] ${
                            isSeen ? "opacity-60" : ""
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--text-primary)] truncate">
                              <GitCommitHorizontal className="size-3.5 shrink-0 text-[var(--text-muted)]" />
                              {entry.clientName}
                              {isSeen && (
                                <span className="inline-flex items-center gap-0.5 text-[9px] font-semibold text-[var(--text-muted)]">
                                  <Check className="size-2.5" />
                                  Visto
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                              {entry.createdAt
                                ? new Date(entry.createdAt).toLocaleDateString("es-AR", {
                                    day: "2-digit",
                                    month: "short",
                                  })
                                : ""}
                            </span>
                          </div>
                          <p className="mt-1 text-[10.5px] font-semibold text-[var(--text-secondary)]">
                            {entry.sectionLabel} · por {entry.authorName}
                          </p>
                          {entry.newText && (
                            <p className="mt-0.5 text-[10.5px] text-[var(--text-muted)] line-clamp-2">
                              {entry.newText}
                            </p>
                          )}
                        </Link>
                      );
                    })
                  )}
                </div>
              )
            ) : (
              <AnimatePresence mode="popLayout">
                {visibleNotifs.length === 0 ? (
                  <motion.p
                    key="empty-notifs"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="text-xs text-[var(--text-muted)] py-6 text-center"
                  >
                    {notifTab === "mentions"
                      ? "No tenés @menciones pendientes."
                      : notifTab === "tasks"
                        ? "Sin novedades de tareas ni planificador."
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
                        {...edgeLightProps()}
                        className="ui-edge-light block rounded-2xl p-3 border transition-colors bg-[var(--bg-canvas)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                            {n.title}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                            {n.createdAt}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--text-secondary)] mt-0.5 line-clamp-2">
                          {formatNotificationBody(n.body)}
                        </p>
                      </Link>
                    </motion.div>
                  ))
                )}
              </AnimatePresence>
            )}
          </motion.div>
        </div>
      </FluidDrawer>
    </div>
  );
}