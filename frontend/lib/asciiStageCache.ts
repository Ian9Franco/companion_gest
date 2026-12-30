"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { GlyphStyle } from "@/lib/asciiLiquidWater";

export interface CachedStageImage {
  src: string;
  name: string;
}

export interface AsciiStagePrefs {
  glyphStyle: GlyphStyle | null;
  image: CachedStageImage | null;
}

const EMPTY_PREFS: AsciiStagePrefs = { glyphStyle: null, image: null };
const CHANGE_EVENT = "companion:ascii-stage-prefs-change";
const memoryCache = new Map<string, AsciiStagePrefs>();

function readPrefs(storageKey: string): AsciiStagePrefs {
  if (typeof window === "undefined") return EMPTY_PREFS;
  const cached = memoryCache.get(storageKey);
  if (cached) return cached;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      memoryCache.set(storageKey, EMPTY_PREFS);
      return EMPTY_PREFS;
    }
    const parsed = JSON.parse(raw) as Partial<AsciiStagePrefs>;
    const glyphStyle: GlyphStyle | null =
      parsed.glyphStyle === "ascii" || parsed.glyphStyle === "braille"
        ? parsed.glyphStyle
        : null;
    const image: CachedStageImage | null =
      parsed.image &&
      typeof parsed.image.src === "string" &&
      parsed.image.src.length > 0
        ? {
            src: parsed.image.src,
            name: typeof parsed.image.name === "string" ? parsed.image.name : "Imagen",
          }
        : null;
    const next: AsciiStagePrefs = { glyphStyle, image };
    memoryCache.set(storageKey, next);
    return next;
  } catch {
    memoryCache.set(storageKey, EMPTY_PREFS);
    return EMPTY_PREFS;
  }
}

function writePrefs(storageKey: string, next: AsciiStagePrefs): boolean {
  memoryCache.set(storageKey, next);
  let persisted = true;
  if (typeof window !== "undefined") {
    try {
      if (!next.glyphStyle && !next.image) {
        window.localStorage.removeItem(storageKey);
      } else {
        window.localStorage.setItem(storageKey, JSON.stringify(next));
      }
    } catch {
      persisted = false;
    }
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: storageKey }));
  }
  return persisted;
}

export function useAsciiStagePrefs(storageKey: string | null) {
  const subscribe = useCallback(
    (cb: () => void) => {
      if (typeof window === "undefined" || !storageKey) return () => {};
      const onCustom = (ev: Event) => {
        const key = (ev as CustomEvent<string>).detail;
        if (!key || key === storageKey) cb();
      };
      const onStorage = (ev: StorageEvent) => {
        if (ev.key === storageKey) {
          memoryCache.delete(storageKey);
          cb();
        }
      };
      window.addEventListener(CHANGE_EVENT, onCustom);
      window.addEventListener("storage", onStorage);
      return () => {
        window.removeEventListener(CHANGE_EVENT, onCustom);
        window.removeEventListener("storage", onStorage);
      };
    },
    [storageKey],
  );

  const getSnapshot = useCallback(
    () => (storageKey ? readPrefs(storageKey) : EMPTY_PREFS),
    [storageKey],
  );

  const prefs = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY_PREFS);

  const setGlyphStyle = useCallback(
    (nextStyle: GlyphStyle) => {
      if (!storageKey) return;
      const cur = readPrefs(storageKey);
      writePrefs(storageKey, { ...cur, glyphStyle: nextStyle });
    },
    [storageKey],
  );

  const setImage = useCallback(
    (nextImage: CachedStageImage | null) => {
      if (!storageKey) return true;
      const cur = readPrefs(storageKey);
      return writePrefs(storageKey, { ...cur, image: nextImage });
    },
    [storageKey],
  );

  return { prefs, setGlyphStyle, setImage };
}

/**
 * Redimensiona y comprime una imagen subida (máx 1600px, WebP/JPEG) para que
 * entre cómodamente en `localStorage` manteniendo nitidez en el shader WebGL.
 */
export async function compressImageFileForStage(file: File): Promise<string> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("read_failed"));
    reader.readAsDataURL(file);
  });

  // Si ya es chica (< 450 KB), guardar directo sin recomprimir
  if (rawDataUrl.length < 600_000) return rawDataUrl;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("decode_failed"));
      el.src = rawDataUrl;
    });
    const maxDim = 1600;
    const iw = img.naturalWidth || img.width;
    const ih = img.naturalHeight || img.height;
    const scale = Math.min(1, maxDim / Math.max(iw, ih, 1));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(iw * scale));
    canvas.height = Math.max(1, Math.round(ih * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return rawDataUrl;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const webp = canvas.toDataURL("image/webp", 0.84);
    if (webp.startsWith("data:image/webp")) return webp;
    return canvas.toDataURL("image/jpeg", 0.84);
  } catch {
    return rawDataUrl;
  }
}
