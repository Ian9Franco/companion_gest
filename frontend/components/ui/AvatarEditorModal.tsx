"use client";

import React, { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Upload, X, ZoomIn } from "lucide-react";
import { MOTION_SPRINGS } from "@/lib/motion/presets";

interface AvatarEditorModalProps {
  open: boolean;
  initialUrl?: string;
  onClose: () => void;
  onSave: (compressedDataUrl: string) => void;
}

/**
 * Mini editor de foto de perfil:
 * Permite subir una imagen, ajustar zoom y encuadre (X/Y) en círculo 128x128
 * y exportarla comprimida en WebP (~4-8 KB) para no saturar la DB.
 */
export function AvatarEditorModal({
  open,
  initialUrl,
  onClose,
  onSave,
}: AvatarEditorModalProps) {
  const [src, setSrc] = useState<string>(initialUrl ?? "");
  const [zoom, setZoom] = useState(1.2);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef<{ x: number; y: number; ox: number; oy: number }>({
    x: 0,
    y: 0,
    ox: 0,
    oy: 0,
  });

  if (!open) return null;

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setSrc(reader.result);
        setZoom(1.15);
        setOffsetX(0);
        setOffsetY(0);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExportCompressed = () => {
    if (!src) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const size = 128;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Recorte circular + zoom + desplazamiento
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();

      const minDim = Math.min(img.width, img.height);
      const baseScale = size / minDim;
      const drawW = img.width * baseScale * zoom;
      const drawH = img.height * baseScale * zoom;

      const x = (size - drawW) / 2 + offsetX;
      const y = (size - drawH) / 2 + offsetY;
      ctx.drawImage(img, x, y, drawW, drawH);

      let out = canvas.toDataURL("image/webp", 0.72);
      if (!out.startsWith("data:image/webp")) {
        out = canvas.toDataURL("image/jpeg", 0.75);
      }
      onSave(out);
      onClose();
    };
    img.src = src;
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-center justify-center p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          transition={MOTION_SPRINGS.gentle}
          onClick={(e) => e.stopPropagation()}
          className="keep-light w-full max-w-sm rounded-2xl bg-white text-[#141413] border border-[#E6E2D8] p-5 shadow-2xl space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-editorial text-lg font-bold">
              Acomodar foto de perfil
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-lg border border-[#E6E2D8] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#9A968E] hover:border-[#141413] py-2.5 text-xs font-bold cursor-pointer bg-[#FAF8F3]">
            <Upload className="w-4 h-4" />
            <span>Elegir imagen (se comprime a WebP 128px)</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleFile}
              className="hidden"
            />
          </label>

          {/* Vista previa circular arrastrable */}
          <div className="flex flex-col items-center gap-3">
            <div
              onPointerDown={(e) => {
                if (!src) return;
                setDragging(true);
                dragStart.current = {
                  x: e.clientX,
                  y: e.clientY,
                  ox: offsetX,
                  oy: offsetY,
                };
              }}
              onPointerMove={(e) => {
                if (!dragging) return;
                setOffsetX(
                  Math.max(-64, Math.min(64, dragStart.current.ox + (e.clientX - dragStart.current.x)))
                );
                setOffsetY(
                  Math.max(-64, Math.min(64, dragStart.current.oy + (e.clientY - dragStart.current.y)))
                );
              }}
              onPointerUp={() => setDragging(false)}
              onPointerLeave={() => setDragging(false)}
              className="w-32 h-32 rounded-full border-2 border-[#4A1426] bg-[#EFE8D2] overflow-hidden relative flex items-center justify-center cursor-grab active:cursor-grabbing select-none"
            >
              {src ? (
                <img
                  src={src}
                  alt="Preview"
                  draggable={false}
                  style={{
                    transform: `translate(${offsetX}px, ${offsetY}px) scale(${zoom})`,
                  }}
                  className="w-full h-full object-cover pointer-events-none"
                />
              ) : (
                <span className="text-[11px] font-semibold text-[#5C5A55] text-center px-3">
                  Sube una foto para encuadrarla
                </span>
              )}
            </div>

            {src && (
              <div className="w-full space-y-2 text-xs">
                <div className="flex items-center gap-2">
                  <ZoomIn className="w-3.5 h-3.5 text-[#5C5A55]" />
                  <span className="w-12 font-semibold">Zoom</span>
                  <input
                    type="range"
                    min={1}
                    max={2.8}
                    step={0.05}
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    className="flex-1"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-16 font-semibold">Horizontal</span>
                  <input
                    type="range"
                    min={-64}
                    max={64}
                    step={1}
                    value={offsetX}
                    onChange={(e) => setOffsetX(Number(e.target.value))}
                    className="flex-1"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-16 font-semibold">Vertical</span>
                  <input
                    type="range"
                    min={-64}
                    max={64}
                    step={1}
                    value={offsetY}
                    onChange={(e) => setOffsetY(Number(e.target.value))}
                    className="flex-1"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-3.5 py-2 text-xs font-bold text-[#5C5A55] hover:bg-[#F2EFE9] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!src}
              onClick={handleExportCompressed}
              className="rounded-xl px-4 py-2 text-xs font-bold bg-[#4A1426] text-white disabled:opacity-40 cursor-pointer"
            >
              Guardar foto
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
