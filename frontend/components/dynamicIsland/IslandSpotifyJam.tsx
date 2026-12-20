"use client";

import { Users } from "lucide-react";
import { useEffect, useState } from "react";
import { ProfileAvatar } from "@/components/ui/ProfileIcon";
import type { SpotifyMediaState } from "@/components/spotify/SpotifyMediaProvider";
import {
  SPOTIFY_JAM_SHARE_STORAGE_KEY,
  type TeamJamNowPlaying,
} from "@/lib/spotify/teamJamTypes";
import { useTeamSpotifyJam } from "@/lib/supabase/useTeamSpotifyJam";
import type { TeamMember } from "@/lib/types";
import type { IslandUi } from "./islandUiClasses";

type Props = {
  ui: IslandUi;
  flavorId: string | null | undefined;
  currentUser: TeamMember | null | undefined;
  media: SpotifyMediaState;
  engaged: boolean;
};

function openTrack(url: string | undefined) {
  if (!url) return;
  window.open(url, "_blank", "noopener,noreferrer");
}

export function IslandSpotifyJam({ ui, flavorId, currentUser, media, engaged }: Props) {
  const { focusRing, muted, ghost } = ui;
  const [shareJam, setShareJam] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setShareJam(localStorage.getItem(SPOTIFY_JAM_SHARE_STORAGE_KEY) === "1");
  }, []);

  const toggleShare = (next: boolean) => {
    setShareJam(next);
    if (typeof window !== "undefined") {
      localStorage.setItem(SPOTIFY_JAM_SHARE_STORAGE_KEY, next ? "1" : "0");
    }
  };

  const { peersOnSameTrack, peersListeningOther } = useTeamSpotifyJam({
    flavorId,
    currentUser,
    media,
    shareEnabled: shareJam,
    engaged,
  });

  const mePlaying = Boolean(media.playing && media.title);

  return (
    <div className="space-y-2.5">
      <label
        className={`flex cursor-pointer items-start gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-3 py-2.5 ${focusRing}`}
      >
        <input
          type="checkbox"
          checked={shareJam}
          onChange={(e) => toggleShare(e.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-[#1DB954]"
        />
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--text-primary)]">
            <Users className="size-3.5 shrink-0 opacity-80" />
            Jam con el equipo
          </span>
          <span className={`mt-0.5 block text-[10px] leading-snug ${muted}`}>
            Sin API de Spotify Jam: avisamos en tiempo real qué suena y abrís la misma pista en tu
            app.
          </span>
        </span>
      </label>

      {shareJam && peersOnSameTrack.length > 0 && mePlaying ? (
        <div className="rounded-xl bg-[#1DB954]/12 px-3 py-2 ring-1 ring-[#1DB954]/25">
          <p className="text-[10px] font-bold uppercase tracking-wide text-[#1a7a3e]">
            Escuchando juntos
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {peersOnSameTrack.map((peer) => (
              <JamPeerChip key={peer.userId} peer={peer} />
            ))}
          </div>
        </div>
      ) : null}

      {shareJam && peersListeningOther.length > 0 ? (
        <ul className="space-y-1.5">
          {peersListeningOther.map((peer) => (
            <li
              key={peer.userId}
              className="flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2"
            >
              <ProfileAvatar
                icon={peer.icon as TeamMember["icon"]}
                color={peer.color}
                avatarUrl={peer.avatarUrl}
                size="xs"
              />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-[var(--text-primary)] truncate">
                  {peer.name}
                </p>
                <p className={`text-[10px] truncate ${muted}`}>
                  {peer.title}
                  {peer.artist ? ` · ${peer.artist}` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openTrack(peer.trackUrl)}
                disabled={!peer.trackUrl}
                title={peer.trackUrl ? "Abrir en Spotify" : "Sin enlace de pista"}
                className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${ghost} disabled:opacity-40 cursor-pointer ${focusRing}`}
              >
                Unirme
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {shareJam && mePlaying && media.trackUrl ? (
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard?.writeText(media.trackUrl ?? "");
          }}
          className={`w-full rounded-xl py-2 text-[10px] font-semibold ${ghost} cursor-pointer ${focusRing}`}
        >
          Copiar enlace de esta pista
        </button>
      ) : null}
    </div>
  );
}

function JamPeerChip({ peer }: { peer: TeamJamNowPlaying }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-2 py-1 text-[10px] font-bold text-[#141413]">
      <ProfileAvatar
        icon={peer.icon as TeamMember["icon"]}
        color={peer.color}
        avatarUrl={peer.avatarUrl}
        size="xs"
      />
      {peer.name.split(" ")[0]}
    </span>
  );
}