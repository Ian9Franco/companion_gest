"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, ExternalLink, Loader2, RefreshCw } from "lucide-react";
import type { Client } from "@/lib/types";
import { resolveInstagramProfileFromClient } from "@/lib/clients/resolveInstagramProfile";

type FeedPost = {
  id: string;
  media_type?: string;
  permalink?: string;
  thumbnail_url?: string;
  timestamp?: string;
  caption?: string;
};

type FeedStory = FeedPost & { media_type: "STORY" };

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
  cached?: boolean;
  syncing?: boolean;
  fetchedAt?: string;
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
}

/** Feed IG desde caché Supabase; Apify solo al tocar Actualizar. */
export function ClientInstagramOrganicPanel({ client }: ClientInstagramOrganicPanelProps) {
  const socialLinksKey = (client.dossier.socialLinks ?? [])
    .map((s) => `${s.platform}\0${s.url}`)
    .join("\n");

  const profile = useMemo(
    () => resolveInstagramProfileFromClient(client, client.dossier),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dossier estable vía socialLinksKey
    [client.websiteUrl, socialLinksKey],
  );

  const [state, setState] = useState<"idle" | "loading" | "refreshing" | "ready" | "error">("idle");
  const [data, setData] = useState<FeedResponse | null>(null);
  const cacheLoadedKeyRef = useRef<string | null>(null);

  const applyResponse = useCallback((json: FeedResponse, resOk: boolean) => {
    setData(json);
    if (!resOk && json.error) {
      setState(json.posts?.length ? "ready" : "error");
      return;
    }
    setState(json.posts && json.posts.length > 0 ? "ready" : "idle");
  }, []);

  const loadCache = useCallback(async () => {
    if (!profile) return;
    setState((s) => (s === "refreshing" ? s : "loading"));
    try {
      const res = await fetch(
        `/api/clients/${encodeURIComponent(client.id)}/instagram-organic?limit=4`,
        { credentials: "same-origin" },
      );
      const json = (await res.json()) as FeedResponse;
      applyResponse(json, res.ok);
    } catch {
      setState("error");
      setData({ ok: false, error: "No se pudo leer el caché del feed." });
    }
  }, [applyResponse, client.id, profile]);

  const refreshFromApify = useCallback(async () => {
    if (!profile) return;
    setState("refreshing");
    try {
      const res = await fetch(
        `/api/clients/${encodeURIComponent(client.id)}/instagram-organic?limit=4&refresh=1`,
        { credentials: "same-origin" },
      );
      const json = (await res.json()) as FeedResponse;
      applyResponse(json, res.ok);
    } catch {
      setState(data?.posts?.length ? "ready" : "error");
      setData((prev) => ({
        ...(prev ?? { ok: false }),
        error: "No se pudo actualizar con Apify.",
      }));
    }
  }, [applyResponse, client.id, data?.posts?.length, profile]);

  useEffect(() => {
    if (!profile) return;
    const key = `${client.id}:${profile.username}`;
    if (cacheLoadedKeyRef.current === key) return;
    cacheLoadedKeyRef.current = key;
    void loadCache();
  }, [client.id, loadCache, profile]);

  if (!profile) return null;

  const posts = data?.posts ?? [];
  const stories = data?.stories ?? [];
  const isRefreshing = state === "refreshing" || Boolean(data?.syncing);

  return (
    <section className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1.5">
          <Camera className="w-3.5 h-3.5" />
          Instagram — últimas publicaciones
        </h3>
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
            onClick={() => void refreshFromApify()}
            disabled={isRefreshing}
            className="p-1.5 rounded-lg border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-50"
            title="Actualizar desde Instagram (Apify)"
          >
            {isRefreshing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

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
          Consultando Apify (puede tardar ~15–30 s)…
        </p>
      )}

      {state === "idle" && !posts.length && (
        <p className="text-xs text-[var(--text-muted)]">
          Todavía no hay publicaciones guardadas. Tocá actualizar para traer el feed (después queda
          en caché al instante).
        </p>
      )}

      {data?.error && (state === "error" || (state === "ready" && !isRefreshing)) && (
        <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
          {data.error}
        </p>
      )}

      {data?.hints?.map((hint) => (
        <p key={hint} className="text-[11px] text-[var(--text-muted)]">
          {hint}
        </p>
      ))}

      {stories.length > 0 && (
        <div className="space-y-2">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--text-muted)]">
            Historias hoy
          </p>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {stories.map((s) => (
              <a
                key={s.id}
                href={s.permalink || profile.profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="shrink-0 w-16 h-16 rounded-full p-0.5 bg-gradient-to-tr from-[#f58529] via-[#dd2a7b] to-[#8134af]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={s.thumbnail_url}
                  alt=""
                  className="w-full h-full rounded-full object-cover border-2 border-[var(--bg-surface)]"
                />
              </a>
            ))}
          </div>
        </div>
      )}

      {stories.length === 0 && data?.storiesNote && !isRefreshing && (
        <p className="text-[11px] text-[var(--text-muted)]">{data.storiesNote}</p>
      )}

      {posts.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {posts.map((post) => {
            const href = post.permalink || profile.profileUrl;
            return (
              <a
                key={post.id}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="group rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-canvas)] aspect-square relative"
              >
                {post.thumbnail_url ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={post.thumbnail_url}
                    alt=""
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[10px] text-[var(--text-muted)]">
                    {post.media_type ?? "Post"}
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-2 pt-6">
                  <p className="text-[10px] text-white/90 line-clamp-2">
                    {post.caption ? truncateCaption(post.caption) : formatWhen(post.timestamp)}
                  </p>
                </div>
              </a>
            );
          })}
        </div>
      )}

      {posts.length > 0 && (
        <p className="text-[10px] text-[var(--text-muted)]">
          {data?.cached ? "Caché en servidor" : "Fuente: Apify"}
          {data?.fetchedAt ? ` · ${formatFetchedAt(data.fetchedAt)}` : ""}
        </p>
      )}
    </section>
  );
}