"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  DrivePreviewWindows,
  type DrivePreviewItem,
} from "@/components/team/DrivePreviewWindows";

export const DRIVE_PREVIEW_OPEN_EVENT = "companion:drive-preview-open";

export type OpenDrivePreviewPayload = {
  id: string;
  url: string;
  type: string;
  name: string;
};

/**
 * Abre (o trae al frente si ya estaba abierto) un archivo de Drive en el host
 * global persistente. Sobrevive al cierre del drawer de Drive y a la navegación.
 */
export function openDrivePreviewWindow(payload: OpenDrivePreviewPayload): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<OpenDrivePreviewPayload>(DRIVE_PREVIEW_OPEN_EVENT, { detail: payload }),
  );
}

/**
 * Contenedor global de ventanas flotantes de vista previa de Google Drive.
 * Se monta una sola vez en `DashboardChrome` para que los archivos abiertos
 * no se cierren cuando el usuario cierra la sidebar de Drive o cambia de sección.
 */
export function GlobalDrivePreviewWindows() {
  const [previews, setPreviews] = useState<DrivePreviewItem[]>([]);
  const seqRef = useRef(0);
  const zRef = useRef(130);

  const focusPreview = useCallback((id: string) => {
    const nextZ = ++zRef.current;
    setPreviews((prev) => prev.map((p) => (p.id === id ? { ...p, zIndex: nextZ } : p)));
  }, []);

  const closePreview = useCallback((id: string) => {
    setPreviews((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((p) => p.id !== id);
    });
  }, []);

  const closeAllPreviews = useCallback(() => {
    setPreviews((prev) => {
      for (const p of prev) URL.revokeObjectURL(p.url);
      return [];
    });
  }, []);

  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<OpenDrivePreviewPayload>).detail;
      if (!detail?.id || !detail?.url) return;

      setPreviews((prev) => {
        const exists = prev.find((p) => p.id === detail.id);
        if (exists) {
          // Ya estaba abierto: liberamos el blob nuevo duplicado y traemos al frente.
          if (detail.url !== exists.url) URL.revokeObjectURL(detail.url);
          const nextZ = ++zRef.current;
          return prev.map((p) => (p.id === detail.id ? { ...p, zIndex: nextZ } : p));
        }
        const offsetIndex = seqRef.current++;
        const zIndex = ++zRef.current;
        return [...prev, { ...detail, zIndex, offsetIndex }];
      });
    };

    window.addEventListener(DRIVE_PREVIEW_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(DRIVE_PREVIEW_OPEN_EVENT, onOpen);
  }, []);

  return (
    <DrivePreviewWindows
      previews={previews}
      onFocus={focusPreview}
      onClose={closePreview}
      onCloseAll={closeAllPreviews}
    />
  );
}
