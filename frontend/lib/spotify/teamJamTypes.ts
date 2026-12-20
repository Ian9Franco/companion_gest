export type TeamJamNowPlaying = {
  userId: string;
  name: string;
  color: string;
  icon: string;
  avatarUrl?: string;
  title: string;
  artist: string;
  albumArt?: string;
  playing: boolean;
  trackUrl?: string;
  updatedAt: string;
};

export const SPOTIFY_JAM_SHARE_STORAGE_KEY = "companion_spotify_jam_share_v1";