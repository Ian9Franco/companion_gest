"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { fetchNativeTool, isLocalNativeHost } from "@/lib/nativeFetch";
import { ENV_CONFIG } from "@/lib/supabase/config";
import {
  clearSpotifyTokens,
  exchangeSpotifyCode,
  fetchSpotifyPlayback,
  getStoredSpotifyTokens,
  sendSpotifyPlaybackCommand,
  startSpotifyLogin,
} from "@/lib/spotify/pkce";
import { spotifyCommandNotice } from "@/lib/spotify/commandErrors";

export type SpotifyMediaState = {
  active: boolean;
  title?: string;
  artist?: string;
  albumArt?: string;
  playing?: boolean;
  deviceName?: string;
  connectedSpotify?: boolean;
  notice?: string;
  progressMs?: number;
  durationMs?: number;
  trackUrl?: string;
};

type SpotifyMediaContextValue = {
  media: SpotifyMediaState;
  spotifyClientId: string;
  hasCustomClientId: boolean;
  askClientId: boolean;
  clientIdDraft: string;
  setAskClientId: (v: boolean) => void;
  setClientIdDraft: (v: string) => void;
  saveCustomClientIdAndLogin: () => void;
  connectSpotify: () => void;
  disconnectSpotify: () => void;
  sendAction: (action: "playpause" | "next" | "prev") => Promise<void>;
  engaged: boolean;
  syncMedia: () => Promise<void>;
};

const SpotifyMediaContext = createContext<SpotifyMediaContextValue | null>(null);

export function SpotifyMediaProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [customClientId, setCustomClientId] = useState<string>(() =>
    typeof window !== "undefined"
      ? localStorage.getItem("companion_spotify_client_id") ?? ""
      : "",
  );
  const [askClientId, setAskClientId] = useState(false);
  const [clientIdDraft, setClientIdDraft] = useState("");
  const spotifyClientId = ENV_CONFIG.spotifyClientId || customClientId;
  const [media, setMedia] = useState<SpotifyMediaState>({ active: false });
  const nativeMediaDisabledRef = React.useRef(false);

  const syncMedia = useCallback(async () => {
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
        deviceName: sp.deviceName,
        progressMs: sp.progressMs,
        durationMs: sp.durationMs,
        trackUrl: sp.trackUrl,
        connectedSpotify: true,
        notice: undefined,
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
        const data = (await res.json()) as SpotifyMediaState;
        setMedia({ ...data, connectedSpotify: false });
      }
    } catch {
      /* cloud without Spotify */
    }
  }, [spotifyClientId]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;

    const hasSpotify = () => Boolean(spotifyClientId && getStoredSpotifyTokens());
    const shouldPoll = () =>
      hasSpotify() || (isLocalNativeHost() && !nativeMediaDisabledRef.current);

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
  }, [spotifyClientId, pathname, router, syncMedia]);

  const sendAction = useCallback(
    async (action: "playpause" | "next" | "prev") => {
      if (spotifyClientId && getStoredSpotifyTokens()) {
        const spCmd =
          action === "playpause"
            ? media.playing
              ? "pause"
              : "play"
            : action === "next"
              ? "next"
              : "previous";

        const wasPlaying = media.playing;
        if (action === "playpause") {
          setMedia((m) => ({ ...m, playing: !m.playing, notice: undefined }));
        }
        const res = await sendSpotifyPlaybackCommand(spotifyClientId, spCmd);
        if (!res.ok) {
          if (action === "playpause") {
            setMedia((m) => ({ ...m, playing: wasPlaying }));
          }
          setMedia((m) => ({
            ...m,
            notice: spotifyCommandNotice(res.failure),
          }));
        }
        setTimeout(() => void syncMedia(), 400);
        return;
      }

      if (!isLocalNativeHost() || nativeMediaDisabledRef.current) return;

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
        setTimeout(() => void syncMedia(), 350);
      } catch {
        /* ignore */
      }
    },
    [spotifyClientId, media.playing, syncMedia],
  );

  const connectSpotify = useCallback(() => {
    if (spotifyClientId) {
      void startSpotifyLogin(spotifyClientId);
    } else {
      setAskClientId(true);
      setMedia((m) => ({ ...m, notice: "Requiere Client ID de App Spotify" }));
    }
  }, [spotifyClientId]);

  const saveCustomClientIdAndLogin = useCallback(() => {
    const trimmed = clientIdDraft.trim();
    if (!trimmed) return;
    localStorage.setItem("companion_spotify_client_id", trimmed);
    setCustomClientId(trimmed);
    setAskClientId(false);
    void startSpotifyLogin(trimmed);
  }, [clientIdDraft]);

  const disconnectSpotify = useCallback(() => {
    clearSpotifyTokens();
    setMedia({ active: false, connectedSpotify: false });
  }, []);

  const engaged = Boolean(
    media.connectedSpotify || (media.active && (media.title || media.playing)),
  );

  const value = useMemo(
    () => ({
      media,
      spotifyClientId,
      hasCustomClientId: Boolean(customClientId && !ENV_CONFIG.spotifyClientId),
      askClientId,
      clientIdDraft,
      setAskClientId,
      setClientIdDraft,
      saveCustomClientIdAndLogin,
      connectSpotify,
      disconnectSpotify,
      sendAction,
      engaged,
      syncMedia,
    }),
    [
      media,
      spotifyClientId,
      customClientId,
      askClientId,
      clientIdDraft,
      saveCustomClientIdAndLogin,
      connectSpotify,
      disconnectSpotify,
      sendAction,
      engaged,
      syncMedia,
    ],
  );

  return (
    <SpotifyMediaContext.Provider value={value}>{children}</SpotifyMediaContext.Provider>
  );
}

export function useSpotifyMedia(): SpotifyMediaContextValue {
  const ctx = useContext(SpotifyMediaContext);
  if (!ctx) throw new Error("useSpotifyMedia debe usarse dentro de SpotifyMediaProvider");
  return ctx;
}

export function useSpotifyMediaOptional(): SpotifyMediaContextValue | null {
  return useContext(SpotifyMediaContext);
}