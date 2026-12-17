"use client";

import { fetchNativeTool, isLocalNativeHost } from "@/lib/nativeFetch";
import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Disc3, LogOut, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { MOTION_SPRINGS } from "@/lib/motion/presets";
import { ENV_CONFIG } from "@/lib/supabase/config";
import {
  clearSpotifyTokens,
  exchangeSpotifyCode,
  fetchSpotifyPlayback,
  getStoredSpotifyTokens,
  sendSpotifyPlaybackCommand,
  startSpotifyLogin,
} from "@/lib/spotify/pkce";

interface MediaState {
  active: boolean;
  title?: string;
  artist?: string;
  albumArt?: string;
  playing?: boolean;
  connectedSpotify?: boolean;
  notice?: string;
}

/**
 * Controlador de música integrado en la Sidebar:
 * - Si NEXT_PUBLIC_SPOTIFY_CLIENT_ID está configurado, conecta vía Spotify Web API (OAuth PKCE)
 *   usando tu sesión abierta de Spotify (funciona en Vercel, Windows, Mac y móvil).
 * - Como respaldo local en Windows, consulta /api/media-control.
 */
export function SidebarMediaWidget({ expanded }: { expanded: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const [customClientId, setCustomClientId] = useState<string>(() =>
    typeof window !== "undefined"
      ? localStorage.getItem("companion_spotify_client_id") ?? ""
      : ""
  );
  const [askClientId, setAskClientId] = useState(false);
  const [clientIdDraft, setClientIdDraft] = useState("");
  const spotifyClientId = ENV_CONFIG.spotifyClientId || customClientId;
  const [media, setMedia] = useState<MediaState>({ active: false });
  const [miniOpen, setMiniOpen] = useState(false);
  const miniContainerRef = React.useRef<HTMLDivElement>(null);
  const nativeMediaDisabledRef = React.useRef(false);

  useEffect(() => {
    if (!miniOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (miniContainerRef.current && !miniContainerRef.current.contains(e.target as Node)) {
        setMiniOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMiniOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [miniOpen]);

  const syncMedia = async () => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") {
      return;
    }

    if (spotifyClientId && getStoredSpotifyTokens()) {
      const sp = await fetchSpotifyPlayback(spotifyClientId);
      setMedia({
        active: sp.active,
        playing: sp.playing,
        title: sp.title,
        artist: sp.artist,
        albumArt: sp.albumArt,
        connectedSpotify: true,
      });
      return;
    }

    if (!isLocalNativeHost() || nativeMediaDisabledRef.current) {
      return;
    }

    try {
      const res = await fetchNativeTool("/api/media-control");
      if (res.status === 403 || res.status === 401) {
        nativeMediaDisabledRef.current = true;
        return;
      }
      if (res.ok) {
        const data = (await res.json()) as MediaState;
        setMedia({ ...data, connectedSpotify: false });
      }
    } catch {
      // Silencioso en nube sin Spotify conectado
    }
  };

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;

    const hasSpotify = () => Boolean(spotifyClientId && getStoredSpotifyTokens());
    const shouldPoll = () => hasSpotify() || (isLocalNativeHost() && !nativeMediaDisabledRef.current);

    const startPolling = () => {
      if (interval || cancelled) return;
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (!shouldPoll()) return;
      interval = setInterval(() => {
        if (!shouldPoll()) {
          if (interval) {
            clearInterval(interval);
            interval = null;
          }
          return;
        }
        void syncMedia();
      }, 5000);
    };

    const stopPolling = () => {
      if (interval) {
        clearInterval(interval);
        interval = null;
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void syncMedia().then(() => startPolling());
      } else {
        stopPolling();
      }
    };

    const init = async () => {
      if (typeof window !== "undefined" && spotifyClientId) {
        const params = new URLSearchParams(window.location.search);
        const code = params.get("code");
        if (code) {
          await exchangeSpotifyCode(spotifyClientId, code);
          router.replace(pathname);
        }
      }
      if (cancelled) return;
      await syncMedia();
      startPolling();
    };

    const t = setTimeout(init, 250);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      cancelled = true;
      clearTimeout(t);
      stopPolling();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [spotifyClientId, pathname, router]);

  const sendAction = async (action: "playpause" | "next" | "prev") => {
    if (spotifyClientId && getStoredSpotifyTokens()) {
      const spCmd =
        action === "playpause"
          ? media.playing
            ? "pause"
            : "play"
          : action === "next"
          ? "next"
          : "previous";

      if (action === "playpause") {
        setMedia((m) => ({ ...m, playing: !m.playing }));
      }
      const res = await sendSpotifyPlaybackCommand(spotifyClientId, spCmd);
      if (res.premiumRequired) {
        setMedia((m) => ({
          ...m,
          notice: "Control remoto requiere Spotify Premium",
        }));
      }
      setTimeout(syncMedia, 400);
      return;
    }

    if (!isLocalNativeHost() || nativeMediaDisabledRef.current) {
      return;
    }

    if (action === "playpause") {
      setMedia((m) => ({ ...m, playing: !m.playing }));
    }
    try {
      const res = await fetchNativeTool("/api/media-control", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (res.status === 403 || res.status === 401) {
        nativeMediaDisabledRef.current = true;
        return;
      }
      setTimeout(syncMedia, 350);
    } catch {
      // Ignorar
    }
  };

  const spinningDisc = (
    <motion.div
      animate={media.playing ? { rotate: 360 } : { rotate: 0 }}
      transition={
        media.playing
          ? { repeat: Infinity, duration: 2.8, ease: "linear" }
          : { duration: 0.3 }
      }
      className="flex items-center justify-center"
    >
      <Disc3 className="w-4 h-4" />
    </motion.div>
  );

  const playerControls = (
    <div className="space-y-2">
      <div className="flex items-center gap-2 min-w-0">
        {media.albumArt ? (
          <img
            src={media.albumArt}
            alt={media.title ?? "Album"}
            className="w-8 h-8 rounded-lg object-cover shrink-0"
          />
        ) : (
          <span className="w-7 h-7 rounded-lg bg-[#22C55E]/20 text-[#16A34A] flex items-center justify-center shrink-0">
            {spinningDisc}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold text-[var(--text-sidebar)] truncate">
            {media.active && media.title ? media.title : "Spotify / Música"}
          </p>
          <p className="text-[10px] text-[var(--text-sidebar-muted)] truncate">
            {media.notice
              ? media.notice
              : media.active && media.artist
              ? media.artist
              : "Sin reproducción activa"}
          </p>
        </div>
        {media.connectedSpotify && (
          <button
            type="button"
            onClick={() => {
              clearSpotifyTokens();
              setMedia({ active: false, connectedSpotify: false });
            }}
            title="Desconectar Spotify"
            className="text-[var(--text-sidebar-muted)] hover:text-[var(--text-sidebar)] cursor-pointer shrink-0"
          >
            <LogOut className="w-3 h-3" />
          </button>
        )}
      </div>

      {!media.connectedSpotify && (!media.active || spotifyClientId) ? (
        askClientId && !spotifyClientId ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = clientIdDraft.trim();
              if (!trimmed) return;
              localStorage.setItem("companion_spotify_client_id", trimmed);
              setCustomClientId(trimmed);
              setAskClientId(false);
              startSpotifyLogin(trimmed);
            }}
            className="space-y-1.5"
          >
            <input
              type="text"
              value={clientIdDraft}
              onChange={(e) => setClientIdDraft(e.target.value)}
              placeholder="Client ID de Spotify App..."
              className="w-full rounded-lg border border-white/15 bg-black/20 px-2 py-1 text-[10px] text-[var(--text-sidebar)] placeholder:text-[var(--text-sidebar-muted)] outline-none"
            />
            <div className="flex gap-1">
              <button
                type="submit"
                className="flex-1 rounded-lg bg-[#1DB954] text-black py-1 text-[10px] font-bold cursor-pointer"
              >
                Guardar y entrar
              </button>
              <button
                type="button"
                onClick={() => setAskClientId(false)}
                className="rounded-lg bg-white/10 px-2 py-1 text-[10px] text-[var(--text-sidebar)] cursor-pointer"
              >
                ×
              </button>
            </div>
          </form>
        ) : (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                if (spotifyClientId) {
                  startSpotifyLogin(spotifyClientId);
                } else {
                  setAskClientId(true);
                  setMedia((m) => ({
                    ...m,
                    notice: "Requiere Client ID de App Spotify",
                  }));
                }
              }}
              className="flex-1 rounded-lg bg-[#1DB954] text-black py-1.5 text-[11px] font-bold hover:opacity-90 cursor-pointer"
            >
              Conectar Spotify
            </button>
            {customClientId && !ENV_CONFIG.spotifyClientId && (
              <button
                type="button"
                title="Cambiar Client ID"
                onClick={() => {
                  localStorage.removeItem("companion_spotify_client_id");
                  setCustomClientId("");
                  setAskClientId(true);
                }}
                className="rounded-lg bg-white/10 px-2 py-1.5 text-[10px] text-[var(--text-sidebar)] hover:bg-white/20 cursor-pointer"
              >
                ID
              </button>
            )}
          </div>
        )
      ) : (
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
      )}
    </div>
  );

  if (!expanded) {
    return (
      <div ref={miniContainerRef} className="relative flex justify-center">
        <button
          type="button"
          onClick={() => setMiniOpen((o) => !o)}
          title={
            media.active
              ? `${media.title} — ${media.artist}`
              : "Control multimedia (Spotify)"
          }
          className="w-9 h-9 rounded-xl bg-[var(--bg-sidebar-card)] hover:bg-[var(--bg-sidebar-hover)] flex items-center justify-center text-[#22C55E] cursor-pointer"
        >
          {spinningDisc}
        </button>

        <AnimatePresence>
          {miniOpen && (
            <motion.div
              initial={{ opacity: 0, x: -8, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -6, scale: 0.96 }}
              transition={MOTION_SPRINGS.snappy}
              className="fixed left-24 bottom-24 z-50 w-56 rounded-2xl bg-[var(--bg-sidebar-island)] border border-black/15 p-3 shadow-2xl"
            >
              {playerControls}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <div className="rounded-xl bg-[var(--bg-sidebar-card)] p-2.5 border border-black/10">
      {playerControls}
    </div>
  );
}
