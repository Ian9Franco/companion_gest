"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import type { SpotifyMediaState } from "@/components/spotify/SpotifyMediaProvider";
import type { TeamJamNowPlaying } from "@/lib/spotify/teamJamTypes";
import type { TeamMember } from "@/lib/types";
import { getSupabaseClient } from "./client";
import { ensureRealtimeAuth } from "./teamRealtime";

const JAM_STALE_MS = 45_000;
const BROADCAST_MIN_INTERVAL_MS = 2_500;

function jamTopic(flavorId: string) {
  return `spotify_jam:${flavorId}`;
}

function isFresh(entry: TeamJamNowPlaying) {
  return Date.now() - Date.parse(entry.updatedAt) < JAM_STALE_MS;
}

function trackKey(entry: Pick<TeamJamNowPlaying, "trackUrl" | "title" | "artist">) {
  if (entry.trackUrl) return entry.trackUrl;
  return `${entry.title}`.trim().toLowerCase() + "|" + `${entry.artist}`.trim().toLowerCase();
}

export function sameJamTrack(
  a: Pick<TeamJamNowPlaying, "trackUrl" | "title" | "artist">,
  b: Pick<TeamJamNowPlaying, "trackUrl" | "title" | "artist">,
) {
  if (a.trackUrl && b.trackUrl) return a.trackUrl === b.trackUrl;
  return trackKey(a) === trackKey(b) && Boolean(a.title && b.title);
}

type Options = {
  flavorId: string | null | undefined;
  currentUser: TeamMember | null | undefined;
  media: SpotifyMediaState;
  shareEnabled: boolean;
  engaged: boolean;
};

export function useTeamSpotifyJam({
  flavorId,
  currentUser,
  media,
  shareEnabled,
  engaged,
}: Options) {
  const [peers, setPeers] = useState<TeamJamNowPlaying[]>([]);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const joinedRef = useRef(false);
  const lastSentRef = useRef(0);
  const mapRef = useRef(new Map<string, TeamJamNowPlaying>());
  const publishRef = useRef<() => void>(() => {});

  const userId = currentUser?.id;

  const publishSnapshot = useCallback(() => {
    const ch = channelRef.current;
    if (!ch || !joinedRef.current || !shareEnabled || !engaged || !userId || !currentUser) {
      return;
    }
    const title = media.title?.trim();
    if (!title) return;
    const now = Date.now();
    if (now - lastSentRef.current < BROADCAST_MIN_INTERVAL_MS) return;
    lastSentRef.current = now;

    const payload: TeamJamNowPlaying = {
      userId,
      name: currentUser.name,
      color: currentUser.color,
      icon: currentUser.icon,
      avatarUrl: currentUser.avatarUrl,
      title,
      artist: media.artist?.trim() ?? "",
      albumArt: media.albumArt,
      playing: Boolean(media.playing),
      trackUrl: media.trackUrl,
      updatedAt: new Date().toISOString(),
    };

    void ch.send({
      type: "broadcast",
      event: "now_playing",
      payload,
    });
  }, [shareEnabled, engaged, userId, currentUser, media]);

  useEffect(() => {
    publishRef.current = publishSnapshot;
  }, [publishSnapshot]);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !flavorId || !userId) {
      const t = window.setTimeout(() => setPeers([]), 0);
      return () => window.clearTimeout(t);
    }

    let cancelled = false;
    joinedRef.current = false;
    mapRef.current = new Map();
    const clearTimer = window.setTimeout(() => {
      if (!cancelled) setPeers([]);
    }, 0);

    const flush = () => {
      const list = [...mapRef.current.values()].filter(
        (p) => p.userId !== userId && isFresh(p),
      );
      setPeers(list);
    };

    let ch: RealtimeChannel | null = null;

    void (async () => {
      await ensureRealtimeAuth(supabase);
      if (cancelled) return;

      ch = supabase.channel(jamTopic(flavorId), {
        config: { broadcast: { self: false } },
      });
      channelRef.current = ch;

      ch.on("broadcast", { event: "now_playing" }, ({ payload }) => {
        const entry = payload as TeamJamNowPlaying;
        if (!entry?.userId || entry.userId === userId) return;
        mapRef.current.set(entry.userId, entry);
        flush();
      });

      ch.subscribe((status) => {
        if (cancelled) return;
        if (status === "SUBSCRIBED") {
          joinedRef.current = true;
          lastSentRef.current = 0;
          publishRef.current();
        }
      });
    })();

    const pruneTimer = window.setInterval(() => flush(), 12_000);

    return () => {
      cancelled = true;
      joinedRef.current = false;
      window.clearTimeout(clearTimer);
      window.clearInterval(pruneTimer);
      if (ch) void supabase.removeChannel(ch);
      channelRef.current = null;
      mapRef.current = new Map();
    };
  }, [flavorId, userId]);

  useEffect(() => {
    publishSnapshot();
  }, [publishSnapshot, media.playing, media.title, media.artist, media.trackUrl, shareEnabled]);

  const peersOnSameTrack = peers.filter(
    (p) =>
      p.playing &&
      sameJamTrack(p, {
        trackUrl: media.trackUrl,
        title: media.title ?? "",
        artist: media.artist ?? "",
      }),
  );

  const peersListeningOther = peers.filter(
    (p) => p.playing && !sameJamTrack(p, {
      trackUrl: media.trackUrl,
      title: media.title ?? "",
      artist: media.artist ?? "",
    }),
  );

  return { peers, peersOnSameTrack, peersListeningOther, publishSnapshot };
}