"use client";

import React, { useEffect, useState } from "react";
import { Disc3, Pause, Play, SkipBack, SkipForward } from "lucide-react";

interface MediaState {
  active: boolean;
  title?: string;
  artist?: string;
  source?: string;
  playing?: boolean;
}

/**
 * Controlador nativo de música (Spotify / YouTube / Sistema Operativo)
 * adaptado a los tokens de la Sidebar (incluyendo modo Noche invertido).
 */
export function SidebarMediaWidget({ expanded }: { expanded: boolean }) {
  const [media, setMedia] = useState<MediaState>({ active: false });

  const fetchMedia = async () => {
    try {
      const res = await fetch("/api/media-control");
      if (res.ok) {
        const data = (await res.json()) as MediaState;
        setMedia(data);
      }
    } catch {
      // Silencioso si no hay sesión multimedia
    }
  };

  useEffect(() => {
    const t = setTimeout(fetchMedia, 300);
    const interval = setInterval(fetchMedia, 6000);
    return () => {
      clearTimeout(t);
      clearInterval(interval);
    };
  }, []);

  const sendAction = async (action: "playpause" | "next" | "prev") => {
    if (action === "playpause") {
      setMedia((m) => ({ ...m, playing: !m.playing }));
    }
    try {
      await fetch("/api/media-control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      setTimeout(fetchMedia, 350);
    } catch {
      // Ignorar errores de control
    }
  };

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => sendAction("playpause")}
        title={
          media.active
            ? `${media.title} — ${media.artist}`
            : "Control multimedia (Spotify / YouTube)"
        }
        className="w-9 h-9 mx-auto rounded-xl bg-[var(--bg-sidebar-card)] hover:bg-[var(--bg-sidebar-hover)] flex items-center justify-center text-[#22C55E] cursor-pointer"
      >
        <Disc3 className={`w-4 h-4 ${media.playing ? "animate-spin" : ""}`} />
      </button>
    );
  }

  return (
    <div className="rounded-xl bg-[var(--bg-sidebar-card)] p-2.5 space-y-2 border border-black/10">
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-7 h-7 rounded-lg bg-[#22C55E]/20 text-[#16A34A] flex items-center justify-center shrink-0">
          <Disc3 className={`w-3.5 h-3.5 ${media.playing ? "animate-spin" : ""}`} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold text-[var(--text-sidebar)] truncate">
            {media.active && media.title ? media.title : "Spotify / YouTube"}
          </p>
          <p className="text-[10px] text-[var(--text-sidebar-muted)] truncate">
            {media.active && media.artist
              ? media.artist
              : "Sin reproducción activa"}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-1">
        <button
          type="button"
          onClick={() => sendAction("prev")}
          title="Anterior"
          className="flex-1 h-7 rounded-lg bg-black/10 hover:bg-black/20 flex items-center justify-center text-[var(--text-sidebar)] cursor-pointer"
        >
          <SkipBack className="w-3 h-3" />
        </button>
        <button
          type="button"
          onClick={() => sendAction("playpause")}
          title={media.playing ? "Pausar" : "Reproducir"}
          className="flex-1 h-7 rounded-lg bg-[var(--bg-sidebar-active)] text-[var(--text-sidebar-active)] hover:opacity-90 flex items-center justify-center cursor-pointer"
        >
          {media.playing ? (
            <Pause className="w-3.5 h-3.5" />
          ) : (
            <Play className="w-3.5 h-3.5" />
          )}
        </button>
        <button
          type="button"
          onClick={() => sendAction("next")}
          title="Siguiente"
          className="flex-1 h-7 rounded-lg bg-black/10 hover:bg-black/20 flex items-center justify-center text-[var(--text-sidebar)] cursor-pointer"
        >
          <SkipForward className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}
