"use client";

import React, { useState } from "react";
import { Check, Download, ImagePlus, Loader2 } from "lucide-react";
import { SlidingGroup } from "@/components/ui/SlidingGroup";
import { edgeLightProps } from "@/components/ui/EdgeLight";
import type { AiCompetitorSnapshot } from "@/lib/ai/clientPromptBuilder";
import {
  buildVisualCollageBlob,
  copyCollageToClipboard,
  downloadCollagePng,
  type CollagePostItem,
  type VisualCollageMode,
} from "@/lib/ai/visualCollageBuilder";

interface AiVisualCollageBarProps {
  clientId: string;
  clientName: string;
  competitors: AiCompetitorSnapshot[];
}

interface OrganicApiPost {
  thumbnail_url?: string;
  media_url?: string;
  media_urls?: string[];
  media_type?: string;
  caption?: string;
  like_count?: number;
  likes_count?: number;
  comments_count?: number;
  views_count?: number;
  shares_count?: number;
}

interface OrganicApiResponse {
  ok?: boolean;
  username?: string;
  posts?: OrganicApiPost[];
}

/**
 * Barra compacta para generar una grilla PNG comparativa (feed cliente + competidores)
 * pensada para pegar con Ctrl+V junto al prompt en ChatGPT / Claude / Gemini.
 */
export function AiVisualCollageBar({
  clientId,
  clientName,
  competitors,
}: AiVisualCollageBarProps) {
  const [mode, setMode] = useState<VisualCollageMode>("covers");
  const [busy, setBusy] = useState<"copy" | "download" | null>(null);
  const [copied, setCopied] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const fetchCollage = async () => {
    let clientHandle: string | null = null;
    let clientPosts: CollagePostItem[] = [];

    try {
      const res = await fetch(
        `/api/clients/${encodeURIComponent(clientId)}/instagram-organic`,
        { cache: "no-store", credentials: "same-origin" },
      );
      if (res.ok) {
        const json = (await res.json()) as OrganicApiResponse;
        clientHandle = json.username ?? null;
        clientPosts = (json.posts ?? [])
          .map((p) => ({
            imageUrl: (p.thumbnail_url || p.media_url || "").trim(),
            mediaUrls: p.media_urls,
            mediaType: p.media_type,
            caption: p.caption,
            likesCount: p.like_count ?? p.likes_count,
            commentsCount: p.comments_count,
            viewsCount: p.views_count,
            sharesCount: p.shares_count,
          }))
          .filter((p) => Boolean(p.imageUrl) && !/\.mp4(\?|$)/i.test(p.imageUrl));
      }
    } catch {
      /* si no hay feed IG cacheado, seguimos con competidores si hay */
    }

    return buildVisualCollageBlob({
      clientName,
      clientHandle,
      clientPosts,
      competitors,
      maxPerRow: 4,
      mode,
    });
  };

  const slugName = clientName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

  const handleAction = async (mode: "copy" | "download") => {
    if (busy) return;
    setBusy(mode);
    setFeedback(null);
    setCopied(false);

    try {
      const result = await fetchCollage();
      const imgLabel = result.loadedCount === 1 ? "1 imagen" : `${result.loadedCount} imágenes`;
      const rowLabel = result.rowsCount === 1 ? "1 fila" : `${result.rowsCount} filas`;
      const skippedLabel =
        result.skippedCount > 0
          ? ` · ${result.skippedCount} ${result.skippedCount === 1 ? "expirada omitida" : "expiradas omitidas"}`
          : "";

      if (mode === "copy") {
        const ok = await copyCollageToClipboard(result.blob);
        if (ok) {
          setCopied(true);
          setFeedback(`Collage listo (${imgLabel} en ${rowLabel}). Pegalo con Ctrl+V junto al prompt.${skippedLabel}`);
          window.setTimeout(() => setCopied(false), 2600);
        } else {
          downloadCollagePng(result.blob, `collage-visual-${slugName || "cliente"}.png`);
          setFeedback(`Tu navegador bloqueó copiar imagen: se descargó el PNG (${imgLabel}).${skippedLabel}`);
        }
      } else {
        downloadCollagePng(result.blob, `collage-visual-${slugName || "cliente"}.png`);
        setFeedback(`PNG descargado (${imgLabel}).${skippedLabel}`);
      }
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "No se pudo armar el collage visual.",
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 px-3.5 py-2.5 space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-extrabold text-[var(--text-primary)] inline-flex items-center gap-1.5">
            <ImagePlus className="size-3.5 text-[var(--ui-accent-ink)] shrink-0" />
            <span>Collage visual (feed + competencia)</span>
          </p>
          <p className="text-[10.5px] text-[var(--text-muted)]">
            Genera una grilla PNG etiquetada con likes para pegar junto al prompt en ChatGPT o Gemini.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <SlidingGroup
            aria-label="Modo de collage visual"
            className="inline-flex items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 p-0.5 text-[10.5px] font-bold"
          >
            <button
              type="button"
              aria-pressed={mode === "covers"}
              onClick={() => setMode("covers")}
              className="ui-option rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer whitespace-nowrap"
            >
              Portadas
            </button>
            <button
              type="button"
              aria-pressed={mode === "carousels"}
              onClick={() => setMode("carousels")}
              className="ui-option rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer whitespace-nowrap"
              title="Incluye todos los slides de cada carrusel/post estático (omite reels)"
            >
              Carruseles
            </button>
          </SlidingGroup>

          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handleAction("copy")}
            {...edgeLightProps<HTMLButtonElement>()}
            className="ui-edge-light ai-context-chip inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-60"
            data-state={copied ? "active" : "empty"}
          >
            {busy === "copy" ? (
              <Loader2 className="size-3 animate-spin" />
            ) : copied ? (
              <Check className="size-3 text-[var(--ui-accent-ink)]" />
            ) : (
              <ImagePlus className="size-3" />
            )}
            <span>{busy === "copy" ? "Armando…" : copied ? "Copiado" : "Copiar PNG"}</span>
          </button>

          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handleAction("download")}
            title="Descargar collage PNG"
            aria-label="Descargar collage PNG"
            {...edgeLightProps<HTMLButtonElement>()}
            className="ui-edge-light ai-context-chip inline-flex size-7 items-center justify-center rounded-xl cursor-pointer disabled:opacity-60"
          >
            {busy === "download" ? (
              <Loader2 className="size-3 animate-spin" />
            ) : (
              <Download className="size-3" />
            )}
          </button>
        </div>
      </div>

      {feedback ? (
        <p className="text-[10.5px] font-medium text-[var(--text-secondary)]">
          {feedback}
        </p>
      ) : null}
    </div>
  );
}
