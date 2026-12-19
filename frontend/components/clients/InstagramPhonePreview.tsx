"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight, ExternalLink, Volume2, VolumeX, X } from "lucide-react";
import { getFluidShellTransition } from "@/lib/motion/presets";

export type PhonePreviewMedia = {
  id: string;
  kind: "story" | "post";
  media_type?: string;
  permalink?: string;
  thumbnail_url?: string;
  media_url?: string;
  caption?: string;
  timestamp?: string;
};

export function isVideoMediaUrl(item: { media_url?: string; media_type?: string }): boolean {
  const url = (item.media_url ?? "").toLowerCase();
  const type = (item.media_type ?? "").toLowerCase();
  if (url.includes(".mp4") || url.includes(".mov") || url.includes("video")) return true;
  return type === "video" || type === "reel" || type === "reels";
}

type Props = {
  items: PhonePreviewMedia[];
  activeIndex: number | null;
  username: string;
  profileUrl: string;
  onChangeIndex: (next: number) => void;
  onClose: () => void;
};

/**
 * Reproductor flotante con forma de teléfono, no bloqueante, ubicado a la derecha
 * (sobre la columna de cambios Git) para ver historias, reels y posts sin salir de la ficha.
 */
export function InstagramPhonePreview({
  items,
  activeIndex,
  username,
  profileUrl,
  onChangeIndex,
  onClose,
}: Props) {
  const reducedMotion = useReducedMotion();
  const [muted, setMuted] = useState(true);
  const transition = getFluidShellTransition(reducedMotion);

  if (typeof document === "undefined") return null;

  const active = activeIndex !== null ? items[activeIndex] ?? null : null;
  const isVideo = active ? isVideoMediaUrl(active) : false;
  const hasPrev = activeIndex !== null && activeIndex > 0;
  const hasNext = activeIndex !== null && activeIndex < items.length - 1;

  return createPortal(
    <AnimatePresence>
      {active ? (
        <motion.aside
          key="ig-phone-preview"
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 48, scale: 0.96 }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: 1, x: 0, scale: 1 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 36, scale: 0.96 }}
          transition={transition}
          role="dialog"
          aria-label={`Vista previa de @${username}`}
          className="fixed right-3 top-20 z-[115] flex h-[min(78dvh,38rem)] w-[min(90vw,21.5rem)] flex-col overflow-hidden rounded-[2.4rem] border-[6px] border-[#141413] bg-black text-white shadow-[0_28px_64px_-16px_rgba(0,0,0,0.65)] lg:right-4"
        >
          {/* Barra superior tipo isla / notch */}
          <div className="pointer-events-none absolute inset-x-0 top-2 z-20 flex justify-center">
            <span className="h-4 w-20 rounded-full bg-black/90 ring-1 ring-white/15" aria-hidden />
          </div>

          {/* Header overlay */}
          <div className="relative z-10 flex items-center justify-between gap-2 bg-gradient-to-b from-black/80 via-black/40 to-transparent px-3.5 pb-3 pt-8">
            <div className="min-w-0">
              <p className="truncate text-xs font-extrabold leading-tight">@{username}</p>
              <p className="text-[10px] font-semibold text-white/75">
                {active.kind === "story" ? "Historia" : active.media_type || "Publicación"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {isVideo ? (
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? "Activar sonido" : "Silenciar"}
                  className="grid size-7 cursor-pointer place-items-center rounded-full bg-white/15 hover:bg-white/25"
                >
                  {muted ? <VolumeX className="size-3.5" /> : <Volume2 className="size-3.5" />}
                </button>
              ) : null}
              <a
                href={active.permalink || profileUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Abrir en Instagram"
                title="Abrir en Instagram"
                className="grid size-7 place-items-center rounded-full bg-white/15 hover:bg-white/25"
              >
                <ExternalLink className="size-3.5" />
              </a>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar reproductor"
                className="grid size-7 cursor-pointer place-items-center rounded-full bg-white/15 hover:bg-white/25"
              >
                <X className="size-3.5" />
              </button>
            </div>
          </div>

          {/* Media */}
          <div className="relative flex min-h-0 flex-1 items-center justify-center bg-black">
            {isVideo && active.media_url ? (
              <video
                key={active.id}
                src={active.media_url}
                poster={active.thumbnail_url}
                autoPlay
                loop
                playsInline
                muted={muted}
                controls
                className="max-h-full max-w-full object-contain"
              />
            ) : active.media_url || active.thumbnail_url ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                key={active.id}
                src={active.thumbnail_url || active.media_url}
                alt={active.caption?.slice(0, 80) || "Publicación de Instagram"}
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <p className="px-4 text-center text-xs text-white/70">Vista previa no disponible.</p>
            )}

            {hasPrev ? (
              <button
                type="button"
                onClick={() => onChangeIndex(activeIndex! - 1)}
                aria-label="Anterior"
                className="absolute left-2 top-1/2 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-black/55 text-white hover:bg-black/80"
              >
                <ChevronLeft className="size-4" />
              </button>
            ) : null}
            {hasNext ? (
              <button
                type="button"
                onClick={() => onChangeIndex(activeIndex! + 1)}
                aria-label="Siguiente"
                className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-full bg-black/55 text-white hover:bg-black/80"
              >
                <ChevronRight className="size-4" />
              </button>
            ) : null}
          </div>

          {/* Caption footer */}
          <div className="shrink-0 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-4 pb-4 pt-3">
            {active.caption ? (
              <p className="line-clamp-3 text-[11px] leading-snug text-white/90">
                {active.caption}
              </p>
            ) : (
              <p className="text-[10px] text-white/60">
                {activeIndex! + 1} / {items.length}
              </p>
            )}
          </div>
        </motion.aside>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
