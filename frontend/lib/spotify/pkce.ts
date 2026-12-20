/**
 * Cliente ligero de Spotify Web API usando OAuth 2.0 PKCE (sin Client Secret).
 * Funciona tanto en localhost:3000 como en Vercel.
 */

import { interpretSpotifyPlayerCommandResponse } from "@/lib/spotify/commandErrors";

const TOKEN_STORAGE_KEY = "companion_spotify_tokens_v1";
const VERIFIER_STORAGE_KEY = "companion_spotify_pkce_verifier";

export interface SpotifyTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
}

export interface SpotifyPlayback {
  active: boolean;
  playing: boolean;
  title?: string;
  artist?: string;
  albumArt?: string;
  deviceName?: string;
  premiumError?: boolean;
  progressMs?: number;
  durationMs?: number;
  trackUrl?: string;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function generateRandomString(length: number): string {
  const arr = new Uint8Array(length);
  crypto.getRandomValues(arr);
  return base64UrlEncode(arr).slice(0, length);
}

async function sha256Challenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return base64UrlEncode(new Uint8Array(digest));
}

export function getStoredSpotifyTokens(): SpotifyTokens | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SpotifyTokens) : null;
  } catch {
    return null;
  }
}

export function clearSpotifyTokens(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

export async function startSpotifyLogin(clientId: string): Promise<void> {
  const verifier = generateRandomString(64);
  const challenge = await sha256Challenge(verifier);
  sessionStorage.setItem(VERIFIER_STORAGE_KEY, verifier);

  const redirectUri = window.location.origin;
  const scopes = [
    "user-read-playback-state",
    "user-modify-playback-state",
    "user-read-currently-playing",
  ].join(" ");

  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    scope: scopes,
    redirect_uri: redirectUri,
    code_challenge_method: "S256",
    code_challenge: challenge,
  });

  window.location.href = `https://accounts.spotify.com/authorize?${params.toString()}`;
}

export async function exchangeSpotifyCode(
  clientId: string,
  code: string
): Promise<SpotifyTokens | null> {
  const verifier = sessionStorage.getItem(VERIFIER_STORAGE_KEY);
  if (!verifier) return null;

  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: "authorization_code",
    code,
    redirect_uri: window.location.origin,
    code_verifier: verifier,
  });

  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!res.ok) return null;
  const data = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  };

  const tokens: SpotifyTokens = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + data.expires_in * 1000 - 30_000,
  };
  localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
  sessionStorage.removeItem(VERIFIER_STORAGE_KEY);
  return tokens;
}

async function getValidAccessToken(clientId: string): Promise<string | null> {
  const tokens = getStoredSpotifyTokens();
  if (!tokens) return null;
  if (Date.now() < tokens.expiresAt) return tokens.accessToken;
  if (!tokens.refreshToken) return null;

  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: "refresh_token",
    refresh_token: tokens.refreshToken,
  });

  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!res.ok) {
    clearSpotifyTokens();
    return null;
  }

  const data = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  };

  const updated: SpotifyTokens = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? tokens.refreshToken,
    expiresAt: Date.now() + data.expires_in * 1000 - 30_000,
  };
  localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(updated));
  return updated.accessToken;
}

export async function fetchSpotifyPlayback(
  clientId: string
): Promise<SpotifyPlayback> {
  const token = await getValidAccessToken(clientId);
  if (!token) return { active: false, playing: false };

  const res = await fetch("https://api.spotify.com/v1/me/player", {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (res.status === 204) {
    return { active: true, playing: false, title: "Spotify en pausa", artist: "Listo" };
  }
  if (!res.ok) {
    return { active: false, playing: false };
  }

  const data = (await res.json()) as {
    is_playing?: boolean;
    progress_ms?: number;
    device?: { name?: string };
    item?: {
      name?: string;
      duration_ms?: number;
      external_urls?: { spotify?: string };
      artists?: { name: string }[];
      album?: { images?: { url: string }[] };
    };
  };

  return {
    active: true,
    playing: Boolean(data.is_playing),
    title: data.item?.name ?? "Spotify",
    artist: data.item?.artists?.map((a) => a.name).join(", ") ?? "",
    albumArt: data.item?.album?.images?.[2]?.url ?? data.item?.album?.images?.[0]?.url,
    deviceName: data.device?.name,
    progressMs: typeof data.progress_ms === "number" ? data.progress_ms : undefined,
    durationMs:
      typeof data.item?.duration_ms === "number" ? data.item.duration_ms : undefined,
    trackUrl: data.item?.external_urls?.spotify,
  };
}

export async function sendSpotifyPlaybackCommand(
  clientId: string,
  command: "play" | "pause" | "next" | "previous",
) {
  const token = await getValidAccessToken(clientId);
  if (!token) return { ok: false as const, failure: "unknown" as const };

  const method = command === "play" || command === "pause" ? "PUT" : "POST";
  const res = await fetch(`https://api.spotify.com/v1/me/player/${command}`, {
    method,
    headers: { Authorization: `Bearer ${token}` },
  });

  if (res.ok || res.status === 204) {
    return { ok: true as const };
  }

  let apiMessage = "";
  try {
    const body = (await res.json()) as { error?: { message?: string } };
    apiMessage = body.error?.message ?? "";
  } catch {
    /* empty body */
  }

  return interpretSpotifyPlayerCommandResponse(res.status, apiMessage);
}
