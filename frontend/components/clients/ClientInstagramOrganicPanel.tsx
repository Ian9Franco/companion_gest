"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, ExternalLink, Heart, Loader2, MessageCircle, Play, RefreshCw } from "lucide-react";
import type { Client } from "@/lib/types";
import { resolveInstagramProfileFromClient } from "@/lib/clients/resolveInstagramProfile";
import {
  selectFeedAndReels,
  type InstagramFeedMode,
} from "@/lib/instagram/feedMode";
import { organicUsesMetaGraph } from "@/lib/meta/organicExternalFallback";
import {
  instagramMediaProxyUrl,
  isVideoMediaUrl,
  openInstagramPhonePreview,
  type PhonePreviewMedia,
} from "@/components/clients/InstagramPhonePreview";

type FeedPost = {
  id: string;
  media_type?: string;
  permalink?: string;
  thumbnail_url?: string;
  media_url?: string;
  media_urls?: string[];
  timestamp?: string;
  caption?: string;
  like_count?: number;
  comments_count?: number;
};

type FeedStory = FeedPost & { media_type: "STORY" };

type ExternalProvider = "apify" | "instagapi";

type FeedResponse = {
  ok: boolean;
  error?: string;
  username?: string;
  profileUrl?: string;
  posts?: FeedPost[];
  stories?: FeedStory[];
  storiesNote?: string;
  hints?: string[];
  method?: string;
  flavor?: string;
  cached?: boolean;
  syncing?: boolean;
  fetchedAt?: string;
  needsExternalConfirm?: boolean;
  externalProvider?: ExternalProvider;
  externalConfirmMessage?: string;
};

/** Confirmación pendiente antes de gastar cuota de un proveedor externo. */
type ExternalConfirm = {
  provider: ExternalProvider;
  username: string;
  message: string;
};

type ProviderQuotaSnapshot = {
  periodMonth: string;
  providers: {
    apify: {
      configured: boolean;
      live: boolean;
      usedUsd: number;
      limitUsd: number;
      pct: number;
    };
    instagapi: {
      configured: boolean;
      usedUnits: number;
      quotaLimit: number;
      remainingUnits: number;
      pct: number;
    };
    bright_data: {
      configured: boolean;
      usedUnits: number;
      quotaLimit: number;
      remainingUnits: number;
      pct: number;
    };
  };
};

const PROVIDER_LABEL: Record<ExternalProvider, string> = {
  apify: "Apify",
  instagapi: "InstaGapi",
};

function formatWhen(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" });
}

function formatFetchedAt(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("es-AR", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function truncateCaption(text: string, max = 72): string {
  const t = text.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

interface ClientInstagramOrganicPanelProps {
  client: Client;
  onRecordDiff?: (sectionLabel: string, prevText: string, nextText: string) => void;
}

/** Feed IG desde caché Supabase; Apify solo al tocar Actualizar. */
export function ClientInstagramOrganicPanel({ client, onRecordDiff }: ClientInstagramOrganicPanelProps) {
  const socialLinksKey = (client.dossier.socialLinks ?? [])
    .map((s) => `${s.platform}\0${s.url}`)
    .join("\n");

  const profile = useMemo(
    () => resolveInstagramProfileFromClient(client, client.dossier),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dossier estable vía socialLinksKey
    [client.websiteUrl, socialLinksKey],
  );

  const [state, setState] = useState<"idle" | "loading" | "refreshing" | "ready" | "error">("idle");
  const [feedMode, setFeedMode] = useState<InstagramFeedMode>("feed");
  const [hoveredPostId, setHoveredPostId] = useState<string | null>(null);
  const [data, setData] = useState<FeedResponse | null>(null);
  const [fetchingStories, setFetchingStories] = useState(false);
  const [storiesFeedback, setStoriesFeedback] = useState<string | null>(null);
  const [externalConfirm, setExternalConfirm] = useState<ExternalConfirm | null>(null);
  const [providerQuota, setProviderQuota] = useState<ProviderQuotaSnapshot | null>(null);
  const [failedThumbIds, setFailedThumbIds] = useState<Record<string, true>>({});
  const [storiesNowMs, setStoriesNowMs] = useState<number>(() => Date.now());
  const cacheLoadedKeyRef = useRef<string | null>(null);

  const loadProviderQuota = useCallback(async () => {
    try {
      const res = await fetch("/api/instagram-providers/quota", {
        credentials: "same-origin",
      });
      if (!res.ok) return;
      const json = (await res.json()) as ProviderQuotaSnapshot & { ok?: boolean };
      if (json.ok && json.providers) {
        setProviderQuota({ periodMonth: json.periodMonth, providers: json.providers });
      }
    } catch {
      /* best-effort */
    }
  }, []);

  const fetchStoriesToday = useCallback(
    async (options: { allowExternalFallback?: boolean } = {}) => {
      if (!profile || fetchingStories) return;
      setFetchingStories(true);
      setStoriesFeedback(null);
      try {
        const res = await fetch(
          `/api/clients/${encodeURIComponent(client.id)}/instagram-stories`,
          {
            method: "POST",
            credentials: "same-origin",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ allowExternalFallback: options.allowExternalFallback === true }),
          },
        );
        const json = (await res.json()) as {
          ok: boolean;
          error?: string;
          stories?: FeedStory[];
          storiesNote?: string | null;
          usage?: { usedUnits: number; quotaLimit: number };
          needsExternalConfirm?: boolean;
          externalProvider?: ExternalProvider;
          externalConfirmMessage?: string;
        };
        if (json.needsExternalConfirm) {
          setExternalConfirm({
            provider: json.externalProvider ?? "instagapi",
            username: profile.username,
            message:
              json.externalConfirmMessage ??
              `@${profile.username} no está en el Meta Business Portfolio. ¿Consultar historias con InstaGapi?`,
          });
          setStoriesFeedback(null);
          void loadProviderQuota();
          return;
        }
        if (!res.ok || !json.ok) {
          setStoriesFeedback(json.error ?? "No se pudieron consultar historias hoy.");
          return;
        }
        setExternalConfirm(null);
        setData((prev) => ({
          ...(prev ?? { ok: true }),
          stories: json.stories ?? [],
          storiesNote: json.storiesNote ?? undefined,
        }));
        const count = json.stories?.length ?? 0;
        const quota = json.usage
          ? ` · InstaGapi ${json.usage.usedUnits}/${json.usage.quotaLimit}`
          : "";
        if (count > 0) {
          onRecordDiff?.(
            `Instagram · Historias (@${profile.username})`,
            "",
            `+${count} ${count === 1 ? "historia activa" : "historias activas"} detectada(s)`,
          );
        }
        setStoriesFeedback(
          count > 0
            ? `${count} ${count === 1 ? "historia activa" : "historias activas"}${quota}`
            : `Sin historias activas en 24 h${quota}`,
        );
        void loadProviderQuota();
      } catch {
        setStoriesFeedback("Error de red consultando historias.");
      } finally {
        setFetchingStories(false);
      }
    },
    [client.id, fetchingStories, loadProviderQuota, onRecordDiff, profile],
  );

  const applyResponse = useCallback((json: FeedResponse, resOk: boolean) => {
    setStoriesNowMs(Date.now());
    setData(json);
    if (!resOk && json.error) {
      setState(json.posts?.length ? "ready" : "error");
      return;
    }
    setState(json.posts && json.posts.length > 0 ? "ready" : "idle");
  }, []);

  /** Confirma antes de Apify/InstaGapi sin perder las publicaciones ya visibles. */
  const applyConfirmResponse = useCallback((json: FeedResponse) => {
    setData((prev) => {
      const posts = json.posts?.length ? json.posts : (prev?.posts ?? []);
      const stories = json.stories?.length ? json.stories : (prev?.stories ?? []);
      return {
        ...(prev ?? { ok: true }),
        ...json,
        posts,
        stories,
        storiesNote: json.storiesNote ?? prev?.storiesNote,
        error: undefined,
      };
    });
    setState((s) => (s === "refreshing" ? "ready" : s));
  }, []);

  const loadCache = useCallback(async () => {
    if (!profile) return;
    setState((s) => (s === "refreshing" ? s : "loading"));
    for (let attempt = 0; attempt <= 1; attempt++) {
      try {
        const res = await fetch(
          `/api/clients/${encodeURIComponent(client.id)}/instagram-organic?limit=5&mode=${feedMode}`,
          { credentials: "same-origin", cache: "no-store" },
        );
        const json = (await res.json()) as FeedResponse;
        setFailedThumbIds({});
        applyResponse(json, res.ok);
        return;
      } catch {
        if (attempt === 0) {
          await new Promise((resolve) => window.setTimeout(resolve, 900));
          continue;
        }
        setState("error");
        setData({ ok: false, error: "No se pudo leer el caché del feed." });
      }
    }
  }, [applyResponse, client.id, feedMode, profile]);

  const refreshFromApify = useCallback(
    async (options: { allowExternalFallback?: boolean } = {}) => {
      if (!profile) return;
      setState("refreshing");
      const allow = options.allowExternalFallback === true;
      try {
        const params = new URLSearchParams({
          limit: "5",
          mode: feedMode,
          refresh: "1",
        });
        if (allow) params.set("allowExternalFallback", "1");
        const res = await fetch(
          `/api/clients/${encodeURIComponent(client.id)}/instagram-organic?${params.toString()}`,
          { credentials: "same-origin" },
        );
        const json = (await res.json()) as FeedResponse;
        if (json.needsExternalConfirm) {
          applyConfirmResponse(json);
          setExternalConfirm({
            provider: json.externalProvider ?? "apify",
            username: profile.username,
            message:
              json.externalConfirmMessage ??
              `@${profile.username} no está en el Meta Business Portfolio. ¿Traer el feed con Apify?`,
          });
          void loadProviderQuota();
          return;
        }
        setExternalConfirm(null);
        applyResponse(json, res.ok);
        void loadProviderQuota();
      } catch {
        setState(data?.posts?.length ? "ready" : "error");
        setData((prev) => ({
          ...(prev ?? { ok: false }),
          error: "No se pudo actualizar el feed de Instagram.",
        }));
      }
    },
    [applyConfirmResponse, applyResponse, client.id, data?.posts?.length, feedMode, loadProviderQuota, profile],
  );

  const confirmExternalFallback = useCallback(() => {
    if (!externalConfirm) return;
    const pending = externalConfirm;
    setExternalConfirm(null);
    if (pending.provider === "apify") void refreshFromApify({ allowExternalFallback: true });
    else void fetchStoriesToday({ allowExternalFallback: true });
  }, [externalConfirm, fetchStoriesToday, refreshFromApify]);

  useEffect(() => {
    if (!profile) return;
    const key = `${client.id}:${profile.username}`;
    if (cacheLoadedKeyRef.current === key) return;
    cacheLoadedKeyRef.current = key;
    void loadCache();
    void loadProviderQuota();
  }, [client.id, loadCache, loadProviderQuota, profile]);

  const posts = useMemo(() => {
    const list = data?.posts ?? [];
    const sorted = [...list].sort((a, b) => {
      const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0;
      const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0;
      return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
    });
    return selectFeedAndReels(sorted, feedMode, 5);
  }, [data?.posts, feedMode]);
  const stories = useMemo(() => {
    const maxAgeMs = 24 * 60 * 60 * 1000;
    return (data?.stories ?? []).filter((s) => {
      if (!s.timestamp) return false;
      const t = new Date(s.timestamp).getTime();
      if (Number.isNaN(t)) return false;
      const age = storiesNowMs - t;
      return age >= -60 * 60 * 1000 && age <= maxAgeMs;
    });
  }, [data?.stories, storiesNowMs]);
  const isRefreshing = state === "refreshing" || Boolean(data?.syncing);
  const usesMetaGraph = organicUsesMetaGraph(data?.flavor);

  const openPhone = useCallback(
    (kind: "story" | "post", index: number) => {
      if (!profile) return;
      const items: PhonePreviewMedia[] =
        kind === "story"
          ? stories.map((s) => ({
              id: s.id,
              kind: "story",
              media_type: "STORY",
              permalink: s.permalink,
              thumbnail_url: s.thumbnail_url,
              media_url: s.media_url,
              caption: s.caption,
              timestamp: s.timestamp,
            }))
          : posts.map((p) => ({
              id: p.id,
              kind: "post",
              media_type: p.media_type,
              permalink: p.permalink,
              thumbnail_url: p.thumbnail_url,
              media_url: p.media_url,
              media_urls: p.media_urls,
              caption: p.caption,
              timestamp: p.timestamp,
              like_count: p.like_count,
              comments_count: p.comments_count,
            }));
      openInstagramPhonePreview({
        items,
        activeIndex: index,
        username: profile.username,
        profileUrl: profile.profileUrl,
      });
    },
    [posts, profile, stories],
  );

  if (!profile) return null;

  return (
    <section className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1.5">
            <Camera className="w-3.5 h-3.5" />
            Instagram — últimos {feedMode === "reels" ? "5 reels" : feedMode === "both" ? "5 feed + 5 reels" : "5 en feed"}
          </h3>
          <div
            role="group"
            aria-label="Modo de publicaciones de Instagram"
            className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-[10px] font-bold"
          >
            {(
              [
                { id: "feed", label: "Feed (5)" },
                { id: "reels", label: "Reels (5)" },
                { id: "both", label: "Ambos" },
              ] as const
            ).map((opt) => {
              const active = feedMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFeedMode(opt.id)}
                  aria-pressed={active}
                  className={`rounded-md px-2 py-0.5 cursor-pointer transition-colors ${
                    active
                      ? "bg-[var(--ui-accent)] text-[var(--ui-on-accent)]"
                      : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {data?.fetchedAt && (
            <span className="text-[10px] text-[var(--text-muted)] hidden sm:inline">
              Actualizado {formatFetchedAt(data.fetchedAt)}
            </span>
          )}
          <a
            href={profile.profileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-[var(--ui-accent-ink)] hover:underline inline-flex items-center gap-1"
          >
            @{profile.username}
            <ExternalLink className="w-3 h-3" />
          </a>
          <button
            type="button"
            onClick={() => void fetchStoriesToday()}
            disabled={fetchingStories}
            title={
              usesMetaGraph
                ? "Buscar historias activas de hoy (Meta Graph, sin cuota externa)"
                : "Buscar historias activas de hoy (consume 1 request de InstaGapi)"
            }
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-50 cursor-pointer"
          >
            {fetchingStories ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Camera className="w-3 h-3" />
            )}
            <span>Buscar historias hoy</span>
          </button>
          <button
            type="button"
            onClick={() => void refreshFromApify()}
            disabled={isRefreshing}
            className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-50"
            title={
              usesMetaGraph
                ? "Actualizar desde Instagram (Meta Graph)"
                : "Actualizar desde Instagram (Apify)"
            }
          >
            {isRefreshing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {externalConfirm && (
        <div
          role="alertdialog"
          aria-label="Confirmar proveedor externo de Instagram"
          className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2.5 space-y-2"
        >
          <p className="text-xs text-amber-900 dark:text-amber-100">
            {externalConfirm.message}
          </p>
          <p className="text-[10.5px] text-[var(--text-muted)]">
            @{externalConfirm.username} se consultaría con{" "}
            {PROVIDER_LABEL[externalConfirm.provider]} como proveedor externo.
            {providerQuota && externalConfirm.provider === "apify" && (
              <>
                {" "}
                Saldo actual Apify: US${" "}
                {Math.max(
                  0,
                  providerQuota.providers.apify.limitUsd -
                    providerQuota.providers.apify.usedUsd,
                ).toFixed(2)}{" "}
                disponibles (US$ {providerQuota.providers.apify.usedUsd.toFixed(2)} /{" "}
                {providerQuota.providers.apify.limitUsd.toFixed(2)}
                {providerQuota.providers.apify.live ? " · en vivo" : " · estimado"}).
              </>
            )}
            {providerQuota && externalConfirm.provider === "instagapi" && (
              <>
                {" "}
                Saldo actual InstaGapi:{" "}
                {providerQuota.providers.instagapi.remainingUnits} /{" "}
                {providerQuota.providers.instagapi.quotaLimit} requests disponibles.
              </>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={confirmExternalFallback}
              disabled={isRefreshing || fetchingStories}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[10.5px] font-bold text-[var(--text-primary)] hover:border-[var(--ui-accent-ink)] disabled:opacity-50 cursor-pointer"
            >
              Sí, usar {PROVIDER_LABEL[externalConfirm.provider]}
            </button>
            <button
              type="button"
              onClick={() => setExternalConfirm(null)}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-transparent px-2.5 py-1 text-[10.5px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {state === "loading" && posts.length === 0 && (
        <p className="text-xs text-[var(--text-muted)] inline-flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          Leyendo caché…
        </p>
      )}

      {isRefreshing && posts.length > 0 && (
        <p className="text-[11px] text-[var(--text-muted)] inline-flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          Actualizando en segundo plano; se muestran los datos guardados.
        </p>
      )}

      {state === "refreshing" && posts.length === 0 && (
        <p className="text-xs text-[var(--text-muted)] inline-flex items-center gap-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          Consultando Instagram (puede tardar ~15–30 s)…
        </p>
      )}

      {state === "idle" && !posts.length && (
        <p className="text-xs text-[var(--text-muted)]">
          Todavía no hay publicaciones guardadas. Tocá actualizar para traer el feed (después queda
          en caché al instante).
        </p>
      )}

      {data?.error && (state === "error" || (state === "ready" && !isRefreshing)) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
          <span>{data.error}</span>
          <button
            type="button"
            onClick={() => void loadCache()}
            className="shrink-0 rounded-lg border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 text-[10.5px] font-bold hover:bg-amber-500/25 cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      )}

      {data?.hints?.map((hint) => (
        <p key={hint} className="text-[11px] text-[var(--text-muted)]">
          {hint}
        </p>
      ))}

      {storiesFeedback && (
        <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
          {storiesFeedback}
        </p>
      )}

      {stories.length > 0 && (
        <div className="space-y-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
            Historias hoy
          </p>
          <div className="flex gap-2.5 overflow-x-auto px-1.5 py-2.5 touch-pan-x">
            {stories.map((s, idx) => {
              const storyThumb = instagramMediaProxyUrl(s.thumbnail_url);
              const storyRawMedia = instagramMediaProxyUrl(s.media_url);
              const storyIsVideoOnly = !storyThumb && isVideoMediaUrl(s);
              const storyImageUrl = storyThumb ?? (!storyIsVideoOnly ? storyRawMedia : undefined);
              const thumbFailed = Boolean(failedThumbIds[`story-${s.id}`]);
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => openPhone("story", idx)}
                  aria-label="Ver historia en reproductor"
                  className="shrink-0 cursor-pointer w-16 h-16 rounded-full p-0.5 bg-gradient-to-tr from-[#f58529] via-[#dd2a7b] to-[#8134af] transition-transform duration-200 hover:scale-105 touch-manipulation"
                >
                  {storyIsVideoOnly && storyRawMedia && !thumbFailed ? (
                    <video
                      src={storyRawMedia}
                      muted
                      playsInline
                      preload="metadata"
                      onError={() =>
                        setFailedThumbIds((prev) => ({ ...prev, [`story-${s.id}`]: true }))
                      }
                      className="w-full h-full rounded-full object-cover border-2 border-[var(--bg-surface)] pointer-events-none"
                    />
                  ) : storyImageUrl && !thumbFailed ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={storyImageUrl}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedThumbIds((prev) => ({ ...prev, [`story-${s.id}`]: true }))
                      }
                      className="w-full h-full rounded-full object-cover border-2 border-[var(--bg-surface)]"
                    />
                  ) : (
                    <span className="w-full h-full rounded-full border-2 border-[var(--bg-surface)] bg-[var(--bg-canvas)] flex items-center justify-center text-[var(--text-muted)]">
                      {storyIsVideoOnly ? <Play className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {stories.length === 0 && data?.storiesNote && !isRefreshing && (
        <p className="text-[11px] text-[var(--text-muted)]">{data.storiesNote}</p>
      )}

      {posts.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {posts.map((post, idx) => {
            const isVideo = isVideoMediaUrl(post);
            const postThumb = instagramMediaProxyUrl(post.thumbnail_url);
            const postCarouselFirst = instagramMediaProxyUrl(post.media_urls?.[0]);
            const postVideoUrl = instagramMediaProxyUrl(post.media_url);
            const postImageUrl =
              postThumb ?? (!isVideo ? (postCarouselFirst ?? postVideoUrl) : undefined);
            const thumbFailed = Boolean(failedThumbIds[`post-${post.id}`]);
            const showHoverVideo = isVideo && hoveredPostId === post.id && Boolean(postVideoUrl);
            return (
              <button
                key={post.id}
                type="button"
                onClick={() => openPhone("post", idx)}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") setHoveredPostId(post.id);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === "mouse") {
                    setHoveredPostId((cur) => (cur === post.id ? null : cur));
                  }
                }}
                aria-label={post.caption ? `Ver: ${post.caption.slice(0, 60)}` : "Ver publicación"}
                className="group cursor-pointer rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-canvas)] aspect-square relative text-left transition-transform duration-200 hover:z-10 hover:scale-[1.04] hover:shadow-lg touch-manipulation"
              >
                {showHoverVideo ? (
                  <video
                    src={postVideoUrl}
                    poster={postImageUrl}
                    autoPlay
                    muted
                    loop
                    playsInline
                    className="w-full h-full object-cover"
                  />
                ) : postImageUrl && !thumbFailed ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={postImageUrl}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedThumbIds((prev) => ({ ...prev, [`post-${post.id}`]: true }))
                    }
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                  />
                ) : isVideo && postVideoUrl && !thumbFailed ? (
                  <video
                    src={postVideoUrl}
                    muted
                    playsInline
                    preload="metadata"
                    onError={() =>
                      setFailedThumbIds((prev) => ({ ...prev, [`post-${post.id}`]: true }))
                    }
                    className="w-full h-full object-cover pointer-events-none"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[10px] text-[var(--text-muted)]">
                    {post.media_type ?? "Post"}
                  </div>
                )}
                {isVideo && !showHoverVideo ? (
                  <span
                    aria-hidden
                    className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-black/55 text-white"
                  >
                    <Play className="size-3 fill-current" />
                  </span>
                ) : null}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-2 pt-6 space-y-0.5">
                  {(post.like_count != null || post.comments_count != null) ? (
                    <div className="flex items-center gap-2 text-[9.5px] font-bold text-white/95 tabular-nums">
                      {post.like_count != null ? (
                        <span className="inline-flex items-center gap-0.5">
                          <Heart className="size-2.5 text-rose-400" />
                          {post.like_count.toLocaleString("es-AR")}
                        </span>
                      ) : null}
                      {post.comments_count != null ? (
                        <span className="inline-flex items-center gap-0.5">
                          <MessageCircle className="size-2.5 text-white/80" />
                          {post.comments_count.toLocaleString("es-AR")}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                  <p className="text-[10px] text-white/90 line-clamp-2">
                    {post.caption ? truncateCaption(post.caption) : formatWhen(post.timestamp)}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {(posts.length > 0 || providerQuota) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {posts.length > 0 ? (
            <p className="text-[10px] text-[var(--text-muted)]">
              {data?.cached
                ? "Caché en servidor"
                : data?.method === "meta"
                  ? "Fuente: Meta Graph"
                  : data?.method === "apify"
                    ? "Fuente: Apify"
                    : "Fuente: Instagram"}
              {data?.fetchedAt ? ` · ${formatFetchedAt(data.fetchedAt)}` : ""}
            </p>
          ) : (
            <span />
          )}
          {providerQuota && !usesMetaGraph && (
            <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
              {providerQuota.providers.apify.configured && (
                <span
                  title={
                    providerQuota.providers.apify.live
                      ? "Saldo mensual real de Apify en tiempo real"
                      : "Consumo mensual estimado de Apify (local)"
                  }
                  className={`rounded-full border px-2 py-0.5 ${
                    providerQuota.providers.apify.pct >= 80
                      ? "keep-light border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                  }`}
                >
                  Apify US$ {providerQuota.providers.apify.usedUsd.toFixed(2)}/
                  {providerQuota.providers.apify.limitUsd.toFixed(2)}
                  {providerQuota.providers.apify.live ? " · vivo" : ""}
                </span>
              )}
              {providerQuota.providers.instagapi.configured && (
                <span
                  title="Requests mensuales restantes de InstaGapi"
                  className={`rounded-full border px-2 py-0.5 ${
                    providerQuota.providers.instagapi.pct >= 80
                      ? "keep-light border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                  }`}
                >
                  InstaGapi {providerQuota.providers.instagapi.remainingUnits}/
                  {providerQuota.providers.instagapi.quotaLimit} req
                </span>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}