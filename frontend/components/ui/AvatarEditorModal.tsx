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
  const [natSize, setNatSize] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1.1);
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
        const result = reader.result;
        const probe = new Image();
        probe.onload = () => {
          setNatSize({ w: probe.naturalWidth, h: probe.naturalHeight });
        };
        probe.src = result;
        setSrc(result);
        setZoom(1);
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

          <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#9A968E] hover:border-[#141413] py-2.5 text-xs font-bold cursor-pointer bg-[#FAF8F3] text-[#141413]">
            <Upload className="w-4 h-4" />
            <span>Elegir imagen (se comprime a WebP 128px)</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleFile}
              className="hidden"
            />
          </label>

          {/* Área de encuadre amplia con máscara circular (128px) visible sin recortar antes de tiempo */}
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
                  Math.max(-180, Math.min(180, dragStart.current.ox + (e.clientX - dragStart.current.x)))
                );
                setOffsetY(
                  Math.max(-180, Math.min(180, dragStart.current.oy + (e.clientY - dragStart.current.y)))
                );
              }}
              onPointerUp={() => setDragging(false)}
              onPointerLeave={() => setDragging(false)}
              className="w-56 h-56 rounded-2xl border border-[#E6E2D8] bg-[#EFE8D2] overflow-hidden relative flex items-center justify-center cursor-grab active:cursor-grabbing select-none touch-none"
            >
              {src ? (
                <>
                  {(() => {
                    const minDim = natSize ? Math.min(natSize.w, natSize.h) : 128;
                    const baseScale = 128 / minDim;
                    const drawW = natSize ? natSize.w * baseScale * zoom : 128 * zoom;
                    const drawH = natSize ? natSize.h * baseScale * zoom : 128 * zoom;
                    return (
                      <img
                        src={src}
                        alt="Preview"
                        draggable={false}
                        onLoad={(e) => {
                          const el = e.currentTarget;
                          if (!natSize && el.naturalWidth && el.naturalHeight) {
                            setNatSize({ w: el.naturalWidth, h: el.naturalHeight });
                          }
                        }}
                        style={{
                          width: `${drawW}px`,
                          height: `${drawH}px`,
                          maxWidth: "none",
                          maxHeight: "none",
                          transform: `translate(${offsetX}px, ${offsetY}px)`,
                        }}
                        className="pointer-events-none shrink-0"
                      />
                    );
                  })()}
                  {/* Máscara circular guía 128x128: muestra el resto de la imagen atenuado */}
                  <div className="pointer-events-none absolute w-32 h-32 rounded-full border-2 border-white shadow-[0_0_0_9999px_rgba(20,20,19,0.48)]" />
                </>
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
                    min={0.6}
                    max={3}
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
                    min={-180}
                    max={180}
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
                    min={-180}
                    max={180}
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
