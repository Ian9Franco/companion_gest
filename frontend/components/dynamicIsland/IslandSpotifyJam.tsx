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
  const { focusRing, muted, ghost, textPrimary } = ui;
  const [shareJam, setShareJam] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const next = localStorage.getItem(SPOTIFY_JAM_SHARE_STORAGE_KEY) === "1";
    const t = window.setTimeout(() => setShareJam(next), 0);
    return () => window.clearTimeout(t);
  }, []);

  const toggleShare = () => {
    const next = !shareJam;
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
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          role="switch"
          aria-checked={shareJam}
          onClick={toggleShare}
          title={shareJam ? "Jam desactivado" : "Jam con el equipo"}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-bold touch-manipulation cursor-pointer ${focusRing} ${
            shareJam
              ? "bg-[#1DB954]/22 text-[var(--text-sidebar)] ring-1 ring-[#1DB954]/35"
              : ghost
          }`}
        >
          <Users className="size-3.5 shrink-0" />
          Jam
        </button>

        {shareJam && mePlaying && peersOnSameTrack.length > 0 ? (
          <span className={`text-[10px] font-semibold ${muted}`}>· juntos</span>
        ) : null}

        {shareJam &&
          peersOnSameTrack.map((peer) => <JamPeerChip key={peer.userId} peer={peer} />)}
      </div>

      {shareJam && peersListeningOther.length > 0 ? (
        <ul className="space-y-1">
          {peersListeningOther.map((peer) => (
            <li key={peer.userId} className="flex items-center gap-2 min-w-0">
              <ProfileAvatar
                icon={peer.icon as TeamMember["icon"]}
                color={peer.color}
                avatarUrl={peer.avatarUrl}
                size="xs"
              />
              <span className={`min-w-0 flex-1 truncate text-[10px] font-medium ${textPrimary}`}>
                {peer.name.split(" ")[0]}
              </span>
              <button
                type="button"
                onClick={() => openTrack(peer.trackUrl)}
                disabled={!peer.trackUrl}
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${ghost} disabled:opacity-40 cursor-pointer ${focusRing}`}
              >
                Unirme
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function JamPeerChip({ peer }: { peer: TeamJamNowPlaying }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--bg-sidebar-hover)_70%,transparent)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-sidebar)]"
      title={peer.name}
    >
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