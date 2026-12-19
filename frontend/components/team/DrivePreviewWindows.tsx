"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Download, Maximize2, Minimize2, X } from "lucide-react";
import { getFluidShellTransition } from "@/lib/motion/presets";

export type DrivePreviewItem = {
  id: string;
  url: string;
  name: string;
  type: string;
  zIndex: number;
  offsetIndex: number;
};

type Props = {
  previews: DrivePreviewItem[];
  onFocus: (id: string) => void;
  onClose: (id: string) => void;
  onCloseAll: () => void;
};

function PreviewCard({
  item,
  onFocus,
  onClose,
}: {
  item: DrivePreviewItem;
  onFocus: () => void;
  onClose: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const [expanded, setExpanded] = useState(false);
  const transition = getFluidShellTransition(reducedMotion);

  const isImage = item.type.startsWith("image/");
  const isVideo = item.type.startsWith("video/");
  const isAudio = item.type.startsWith("audio/");

  // Cascada horizontal suave para comparar varias imágenes/videos lado a lado.
  const colOffset = (item.offsetIndex % 3) * 44;
  const rowOffset = (item.offsetIndex % 4) * 32;
  const defaultLeft = Math.max(16, 40 + colOffset);
  const defaultTop = Math.max(56, 72 + rowOffset);

  const downloadFile = () => {
    const link = document.createElement("a");
    link.href = item.url;
    link.download = item.name;
    link.click();
  };

  return (
    <motion.div
      drag={!expanded}
      dragMomentum={false}
      dragElastic={0}
      initial={
        reducedMotion
          ? { opacity: 0 }
          : { opacity: 0, scale: 0.94, y: 12 }
      }
      animate={
        reducedMotion
          ? { opacity: 1 }
          : { opacity: 1, scale: 1, y: 0 }
      }
      exit={
        reducedMotion
          ? { opacity: 0 }
          : { opacity: 0, scale: 0.95, y: 8 }
      }
      transition={transition}
      onPointerDown={onFocus}
      style={
        expanded
          ? { zIndex: item.zIndex + 20, inset: "max(0.75rem, env(safe-area-inset-top)) 0.75rem max(0.75rem, env(safe-area-inset-bottom)) 0.75rem" }
          : { zIndex: item.zIndex, left: defaultLeft, top: defaultTop }
      }
      role="dialog"
      aria-label={`Vista previa: ${item.name}`}
      data-drive-preview-window
      className={`pointer-events-auto fixed flex flex-col overflow-hidden rounded-[22px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-[0_24px_60px_-14px_rgba(0,0,0,0.45)] ${
        expanded
          ? "w-auto h-auto"
          : isAudio
            ? "w-[min(92vw,24rem)]"
            : "h-[min(68dvh,30rem)] w-[min(92vw,30rem)] resize overflow-hidden"
      }`}
    >
      <div
        className={`flex shrink-0 items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas-alt)]/75 px-3 py-2 select-none ${
          expanded ? "" : "cursor-grab active:cursor-grabbing"
        }`}
      >
        <span className="min-w-0 flex-1 truncate text-xs font-extrabold">{item.name}</span>
        <button
          type="button"
          onClick={downloadFile}
          title="Descargar"
          aria-label={`Descargar ${item.name}`}
          className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-[var(--ui-hover)]"
        >
          <Download className="size-3.5" aria-hidden />
        </button>
        {!isAudio ? (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            title={expanded ? "Restaurar tamaño" : "Ampliar"}
            aria-label={expanded ? "Restaurar tamaño" : "Ampliar vista previa"}
            className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-[var(--ui-hover)]"
          >
            {expanded ? (
              <Minimize2 className="size-3.5" aria-hidden />
            ) : (
              <Maximize2 className="size-3.5" aria-hidden />
            )}
          </button>
        ) : null}
        <button
          type="button"
          onClick={onClose}
          title="Cerrar vista previa"
          aria-label={`Cerrar ${item.name}`}
          className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg hover:bg-[var(--ui-hover)]"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      </div>

      <div
        className={`flex min-h-0 flex-1 items-center justify-center overflow-hidden ${
          isAudio ? "p-4" : "bg-black/5 p-2"
        }`}
      >
        {isImage ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={item.url}
            alt={item.name}
            draggable={false}
            className="max-h-full max-w-full rounded-xl object-contain select-none"
          />
        ) : isVideo ? (
          <video
            controls
            playsInline
            src={item.url}
            className="max-h-full max-w-full rounded-xl object-contain"
          />
        ) : isAudio ? (
          <audio controls src={item.url} className="w-full" />
        ) : (
          <iframe
            title={item.name}
            sandbox=""
            src={item.url}
            className="h-full w-full rounded-xl bg-white"
          />
        )}
      </div>
    </motion.div>
  );
}

export function DrivePreviewWindows({ previews, onFocus, onClose, onCloseAll }: Props) {
  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="pointer-events-none fixed inset-0 z-[130]">
      <AnimatePresence>
        {previews.map((item) => (
          <PreviewCard
            key={item.id}
            item={item}
            onFocus={() => onFocus(item.id)}
            onClose={() => onClose(item.id)}
          />
        ))}
      </AnimatePresence>
      {previews.length > 1 ? (
        <div className="pointer-events-auto fixed bottom-4 left-4 z-[200]">
          <button
            type="button"
            onClick={onCloseAll}
            className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3.5 py-2 text-xs font-bold text-[var(--text-primary)] shadow-lg backdrop-blur-md hover:bg-[var(--bg-canvas-alt)] cursor-pointer"
          >
            Cerrar vistas previas ({previews.length})
          </button>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
