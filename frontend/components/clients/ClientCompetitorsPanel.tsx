"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ExternalLink,
  Eye,
  Heart,
  Loader2,
  MessageCircle,
  Play,
  Plus,
  Radar,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import {
  isVideoMediaUrl,
  openInstagramPhonePreview,
  type PhonePreviewMedia,
} from "@/components/clients/InstagramPhonePreview";

type CompetitorPost = {
  id: string;
  mediaType: string;
  permalink?: string;
  thumbnailUrl?: string;
  mediaUrl?: string;
  mediaUrls?: string[];
  caption?: string;
  publishedAt?: string;
  likesCount?: number;
  commentsCount?: number;
  viewsCount?: number;
  sourceProvider?: string;
};

type CompetitorItem = {
  id: string;
  username: string;
  displayName: string;
  profileUrl: string;
  lastProvider: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
  posts: CompetitorPost[];
};

type ProviderUsageItem = {
  provider: string;
  unitType: string;
  usedUnits: number;
  quotaLimit: number;
  alertThresholdPct: number;
  circuitOpenUntil: string | null;
};

type CompetitorsResponse = {
  ok: boolean;
  error?: string;
  maxCompetitors?: number;
  competitors?: CompetitorItem[];
  usage?: ProviderUsageItem[];
};

const PROVIDER_LABELS: Record<string, string> = {
  bright_data: "Bright Data",
  instagapi: "InstaGapi",
  apify: "Apify",
};

function formatCompactCount(value?: number): string {
  if (value == null || !Number.isFinite(value)) return "";
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(value);
}

function formatFetchedAt(iso?: string | null): string {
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

function truncateCaption(text: string, max = 64): string {
  const t = text.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

interface ClientCompetitorsPanelProps {
  clientId: string;
  onRecordDiff?: (sectionLabel: string, prevText: string, nextText: string) => void;
}

/**
 * Panel compacto de competidores dentro de "Resumen & Protocolo".
 * - Al montar solo lee caché de Supabase (0 requests a scrapers).
 * - El refresh es 100% manual y por competidor seleccionado (con cooldown en servidor).
 * - Al tocar un post reutiliza `openInstagramPhonePreview` para no duplicar modales.
 */
export function ClientCompetitorsPanel({ clientId, onRecordDiff }: ClientCompetitorsPanelProps) {
  const [loading, setLoading] = useState(true);
  const [competitors, setCompetitors] = useState<CompetitorItem[]>([]);
  const [usage, setUsage] = useState<ProviderUsageItem[]>([]);
  const [maxCompetitors, setMaxCompetitors] = useState(3);

  const [addingOpen, setAddingOpen] = useState(false);
  const [newHandle, setNewHandle] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [syncingId, setSyncingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const loadCache = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/clients/${encodeURIComponent(clientId)}/competitors`,
        { credentials: "same-origin" },
      );
      const json = (await res.json()) as CompetitorsResponse;
      if (!res.ok || !json.ok) {
        setFeedback({ kind: "error", text: json.error ?? "No se pudo leer competencia." });
        return;
      }
      const list = json.competitors ?? [];
      setCompetitors(list);
      setUsage(json.usage ?? []);
      if (json.maxCompetitors) setMaxCompetitors(json.maxCompetitors);
    } catch {
      setFeedback({ kind: "error", text: "Error cargando el caché de competencia." });
    } finally {
      setLoading(false);
    }
  }, [clientId]);

  useEffect(() => {
    void loadCache();
  }, [loadCache]);

  const brightDataUsage = useMemo(
    () => usage.find((u) => u.provider === "bright_data") ?? null,
    [usage],
  );

  const bdNearQuota =
    brightDataUsage &&
    brightDataUsage.quotaLimit > 0 &&
    brightDataUsage.usedUnits / brightDataUsage.quotaLimit >=
      brightDataUsage.alertThresholdPct / 100;

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHandle.trim() || submitting) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/clients/${encodeURIComponent(clientId)}/competitors`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username: newHandle.trim() }),
        },
      );
      const json = (await res.json()) as {
        ok: boolean;
        error?: string;
        competitor?: CompetitorItem;
      };
      if (!res.ok || !json.ok || !json.competitor) {
        setFeedback({ kind: "error", text: json.error ?? "No se pudo agregar." });
        return;
      }
      const prevHandles = competitors.map((c) => `@${c.username}`).join("\n");
      const nextHandles = [...competitors.map((c) => `@${c.username}`), `@${json.competitor.username}`].join("\n");
      onRecordDiff?.("Resumen · Competencia", prevHandles, nextHandles);
      setNewHandle("");
      setAddingOpen(false);
      await loadCache();
      setFeedback({ kind: "ok", text: `@${json.competitor.username} agregado. Tocá Sincronizar para traer posts.` });
    } catch {
      setFeedback({ kind: "error", text: "Error de red al agregar competidor." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSync = async (comp: CompetitorItem) => {
    if (syncingId) return;
    setSyncingId(comp.id);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/clients/${encodeURIComponent(clientId)}/competitors/${encodeURIComponent(comp.id)}`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ limit: 4 }),
        },
      );
      const json = (await res.json()) as {
        ok: boolean;
        error?: string;
        provider?: string;
        itemsNew?: number;
        itemsReturned?: number;
      };
      if (!res.ok || !json.ok) {
        setFeedback({ kind: "error", text: json.error ?? "No se pudo sincronizar." });
        return;
      }
      const label = json.provider ? PROVIDER_LABELS[json.provider] ?? json.provider : "OK";
      if ((json.itemsNew ?? 0) > 0) {
        onRecordDiff?.(
          `Competencia · @${comp.username}`,
          "",
          `+${json.itemsNew} nueva(s) publicación(es) detectada(s) vía ${label}`,
        );
      }
      setFeedback({
        kind: "ok",
        text: `@${comp.username} actualizado vía ${label} (${json.itemsNew ?? 0} nuevos / ${json.itemsReturned ?? 0} leídos).`,
      });
      await loadCache();
    } catch {
      setFeedback({ kind: "error", text: "Error de red al sincronizar." });
    } finally {
      setSyncingId(null);
    }
  };

  const handleDelete = async (comp: CompetitorItem) => {
    if (deletingId) return;
    setDeletingId(comp.id);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/clients/${encodeURIComponent(clientId)}/competitors/${encodeURIComponent(comp.id)}`,
        { method: "DELETE", credentials: "same-origin" },
      );
      const json = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !json.ok) {
        setFeedback({ kind: "error", text: json.error ?? "No se pudo eliminar." });
        return;
      }
      const prevHandles = competitors.map((c) => `@${c.username}`).join("\n");
      const nextHandles = competitors
        .filter((c) => c.id !== comp.id)
        .map((c) => `@${c.username}`)
        .join("\n");
      onRecordDiff?.("Resumen · Competencia", prevHandles, nextHandles);
      await loadCache();
    } catch {
      setFeedback({ kind: "error", text: "Error de red al eliminar." });
    } finally {
      setDeletingId(null);
    }
  };

  const openPostPreview = (comp: CompetitorItem, idx: number) => {
    const items: PhonePreviewMedia[] = comp.posts.map((p) => {
      const isVideo = isVideoMediaUrl({
        media_url: p.mediaUrl,
        media_type: p.mediaType,
      });
      return {
        id: p.id,
        kind: "post",
        media_type: isVideo ? "VIDEO" : p.mediaType,
        permalink: p.permalink,
        thumbnail_url: p.thumbnailUrl,
        media_url: p.mediaUrl ?? p.thumbnailUrl,
        media_urls: p.mediaUrls && p.mediaUrls.length > 1 ? p.mediaUrls : undefined,
        timestamp: p.publishedAt,
        caption: p.caption,
      };
    });
    openInstagramPhonePreview({
      username: comp.username,
      profileUrl: comp.profileUrl,
      items,
      activeIndex: idx,
    });
  };

  return (
    <section className="rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1.5">
            <Radar className="w-3.5 h-3.5" /> Competencia
          </h3>
          <span className="rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
            {competitors.length}/{maxCompetitors}
          </span>
          {brightDataUsage && (
            <span
              title="Consumo mensual de Bright Data (registros)"
              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                bdNearQuota
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400"
                  : "bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-muted)]"
              }`}
            >
              BD {brightDataUsage.usedUnits.toLocaleString("es-AR")}/
              {brightDataUsage.quotaLimit.toLocaleString("es-AR")}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {competitors.length < maxCompetitors && (
            <button
              type="button"
              onClick={() => {
                setAddingOpen((v) => !v);
                setFeedback(null);
              }}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-bold text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50 cursor-pointer"
            >
              {addingOpen ? <X className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
              {addingOpen ? "Cerrar" : "Agregar"}
            </button>
          )}
        </div>
      </div>

      {/* Inline add form */}
      {addingOpen && (
        <form onSubmit={handleAdd} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={newHandle}
            onChange={(e) => setNewHandle(e.target.value)}
            placeholder="@competidor o URL de Instagram"
            autoFocus
            className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
          />
          <button
            type="submit"
            disabled={submitting || !newHandle.trim()}
            className="rounded-xl bg-[var(--accent-primary)] text-white px-4 py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
            Sumar
          </button>
        </form>
      )}

      {/* Feedback */}
      {feedback && (
        <p
          className={`rounded-xl border px-3 py-2 text-[11px] font-medium ${
            feedback.kind === "error"
              ? "bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400"
              : "bg-emerald-500/10 border-emerald-500/20 text-emerald-700 dark:text-emerald-400"
          }`}
        >
          {feedback.text}
        </p>
      )}

      {loading ? (
        <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] py-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Cargando caché de competencia...
        </div>
      ) : competitors.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">
          Todavía no hay competidores cargados. Podés sumar hasta {maxCompetitors} perfiles públicos para seguir sus últimos posts y reels desde caché.
        </p>
      ) : (
        <div
          className={`grid gap-3 ${
            competitors.length === 1
              ? "grid-cols-1"
              : competitors.length === 2
                ? "grid-cols-1 lg:grid-cols-2"
                : "grid-cols-1 md:grid-cols-2 xl:grid-cols-3"
          }`}
        >
          {competitors.map((comp) => (
            <div
              key={comp.id}
              className="rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-subtle)] p-3 flex flex-col gap-2.5 min-w-0"
            >
              {/* Header compacto por competidor */}
              <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                  <a
                    href={comp.profileUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs font-bold text-[var(--text-primary)] hover:underline inline-flex items-center gap-1 truncate max-w-[160px]"
                  >
                    @{comp.username}
                    <ExternalLink className="w-2.5 h-2.5 opacity-60 shrink-0" />
                  </a>
                  {comp.lastProvider && (
                    <span className="rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--text-muted)]">
                      {PROVIDER_LABELS[comp.lastProvider] ?? comp.lastProvider}
                    </span>
                  )}
                  {comp.lastSyncedAt && (
                    <span className="text-[10px] text-[var(--text-muted)] truncate">
                      {formatFetchedAt(comp.lastSyncedAt)}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleSync(comp)}
                    disabled={syncingId !== null}
                    title={`Sincronizar @${comp.username}`}
                    aria-label={`Sincronizar @${comp.username}`}
                    className="inline-flex items-center justify-center size-7 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50 disabled:opacity-50 cursor-pointer"
                  >
                    {syncingId === comp.id ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3 h-3" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(comp)}
                    disabled={deletingId === comp.id}
                    title={`Quitar @${comp.username}`}
                    aria-label={`Quitar @${comp.username}`}
                    className="inline-flex items-center justify-center size-7 rounded-lg hover:bg-rose-500/10 text-[var(--text-muted)] hover:text-rose-500 disabled:opacity-50 cursor-pointer"
                  >
                    {deletingId === comp.id ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Trash2 className="w-3 h-3" />
                    )}
                  </button>
                </div>
              </div>

              {comp.lastError && comp.posts.length === 0 && (
                <p className="text-[10px] text-rose-500 line-clamp-2">{comp.lastError}</p>
              )}

              {/* Mini grilla orgánica sin bloques de texto extra abajo */}
              {comp.posts.length === 0 ? (
                <p className="text-[11px] text-[var(--text-muted)] py-3">
                  Sin posts cacheados. Tocá el botón de sincronizar.
                </p>
              ) : (
                <div
                  className={`grid gap-1.5 ${
                    competitors.length === 1 ? "grid-cols-4" : "grid-cols-4"
                  }`}
                >
                  {comp.posts.map((post, idx) => {
                    const isReel = isVideoMediaUrl({
                      media_url: post.mediaUrl,
                      media_type: post.mediaType,
                    });
                    const imgSrc = post.thumbnailUrl || post.mediaUrl;
                    return (
                      <button
                        key={post.id}
                        type="button"
                        onClick={() => openPostPreview(comp, idx)}
                        title={post.caption ? truncateCaption(post.caption, 100) : `@${comp.username}`}
                        className="group relative aspect-square w-full rounded-xl overflow-hidden bg-black/10 border border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/60 transition-colors cursor-pointer"
                      >
                        {imgSrc ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={imgSrc}
                            alt={post.caption ? truncateCaption(post.caption, 40) : `Post de @${comp.username}`}
                            className="w-full h-full object-cover group-hover:scale-[1.05] transition-transform duration-300"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[9px] font-bold text-[var(--text-muted)]">
                            —
                          </div>
                        )}
                        <span className="absolute top-1 right-1 inline-flex items-center gap-0.5 rounded-full bg-black/65 backdrop-blur-sm px-1 py-0.5 text-[8px] font-bold uppercase text-white leading-none">
                          {isReel && <Play className="w-2 h-2 fill-current" />}
                          {isReel ? "Reel" : post.mediaUrls && post.mediaUrls.length > 1 ? `${post.mediaUrls.length}` : "Post"}
                        </span>
                        {(post.likesCount != null || post.commentsCount != null || post.viewsCount != null) && (
                          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-1.5 pt-4 pb-1 flex items-center gap-1.5 text-[9px] text-white opacity-0 group-hover:opacity-100 transition-opacity">
                            {post.likesCount != null && (
                              <span className="inline-flex items-center gap-0.5">
                                <Heart className="w-2.5 h-2.5" />
                                {formatCompactCount(post.likesCount)}
                              </span>
                            )}
                            {post.commentsCount != null && (
                              <span className="inline-flex items-center gap-0.5">
                                <MessageCircle className="w-2.5 h-2.5" />
                                {formatCompactCount(post.commentsCount)}
                              </span>
                            )}
                            {post.viewsCount != null && (
                              <span className="inline-flex items-center gap-0.5">
                                <Eye className="w-2.5 h-2.5" />
                                {formatCompactCount(post.viewsCount)}
                              </span>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
