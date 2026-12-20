import { hasPinterestEncryptionKey } from "@/lib/pinterest/crypto";

export const PINTEREST_READ_SCOPES = [
  "user_accounts:read",
  "boards:read",
  "pins:read",
] as const;

export const PINTEREST_AUTH_URL = "https://www.pinterest.com/oauth/";
export const PINTEREST_API_BASE = "https://api.pinterest.com/v5";

export type PinterestConfig = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  appUrl: string;
  manualAccessToken: string;
  configured: boolean;
  missing: string[];
};

export function getPinterestConfig(): PinterestConfig {
  const clientId = process.env.PINTEREST_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.PINTEREST_CLIENT_SECRET?.trim() || "";
  const redirectUri = process.env.PINTEREST_REDIRECT_URI?.trim() || "";
  const manualAccessToken = process.env.PINTEREST_ACCESS_TOKEN?.trim() || "";
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    (redirectUri ? new URL(redirectUri).origin : "http://localhost:3000");

  const missing: string[] = [];
  if (!clientId) missing.push("PINTEREST_CLIENT_ID");
  if (!clientSecret) missing.push("PINTEREST_CLIENT_SECRET");
  if (!redirectUri) missing.push("PINTEREST_REDIRECT_URI");
  if (!hasPinterestEncryptionKey()) missing.push("PINTEREST_TOKEN_ENCRYPTION_KEY");

  return {
    clientId,
    clientSecret,
    redirectUri,
    appUrl: appUrl.replace(/\/+$/, ""),
    manualAccessToken,
    configured: missing.length === 0,
    missing,
  };
}

export type PinterestTokenResponse = {
  access_token: string;
  refresh_token?: string;
  token_type?: string;
  expires_in?: number;
  refresh_token_expires_in?: number;
  scope?: string;
};

export type PinterestUserAccount = {
  id?: string;
  username: string;
  profileImage?: string;
};

export type PinterestBoardItem = {
  pinterestBoardId: string;
  name: string;
  description?: string;
  coverImageUrl?: string;
  boardUrl?: string;
  ownerUsername?: string;
  pinCount?: number;
};

export type PinterestPinItem = {
  pinterestPinId: string;
  pinterestBoardId?: string;
  title?: string;
  description?: string;
  imageUrl?: string;
  destinationUrl?: string;
  pinterestUrl?: string;
  mediaType?: string;
  pinCreatedAt?: string;
};

type RawObj = Record<string, unknown>;

function asStr(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : undefined;
}

function asNum(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function basicAuthHeader(clientId: string, clientSecret: string): string {
  return `Basic ${Buffer.from(`${clientId}:${clientSecret}`, "utf8").toString("base64")}`;
}

export class PinterestApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "PinterestApiError";
  }
}

async function fetchWithBackoff(
  url: string | URL,
  init: RequestInit,
  maxRetries = 2,
): Promise<Response> {
  let attempt = 0;
  while (true) {
    const res = await fetch(url, { ...init, cache: "no-store" });
    const retryable = res.status === 429 || (res.status >= 500 && res.status <= 504);
    if (!retryable || attempt >= maxRetries) {
      return res;
    }
    const retryAfterSec = Number(res.headers.get("retry-after") ?? "");
    const delayMs =
      Number.isFinite(retryAfterSec) && retryAfterSec > 0
        ? Math.min(10_000, retryAfterSec * 1000)
        : 600 * Math.pow(2, attempt);
    attempt += 1;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
}

export async function exchangePinterestCode(code: string): Promise<PinterestTokenResponse> {
  const cfg = getPinterestConfig();
  if (!cfg.configured) {
    throw new PinterestApiError(`Faltan variables: ${cfg.missing.join(", ")}`, 503);
  }

  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: cfg.redirectUri,
  });

  const res = await fetchWithBackoff(`${PINTEREST_API_BASE}/oauth/token`, {
    method: "POST",
    headers: {
      Authorization: basicAuthHeader(cfg.clientId, cfg.clientSecret),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new PinterestApiError(`Pinterest token exchange respondió ${res.status}: ${text.slice(0, 240)}`, res.status);
  }
  return JSON.parse(text) as PinterestTokenResponse;
}

export async function refreshPinterestToken(refreshToken: string): Promise<PinterestTokenResponse> {
  const cfg = getPinterestConfig();
  if (!cfg.configured) {
    throw new PinterestApiError(`Faltan variables: ${cfg.missing.join(", ")}`, 503);
  }

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });

  const res = await fetchWithBackoff(`${PINTEREST_API_BASE}/oauth/token`, {
    method: "POST",
    headers: {
      Authorization: basicAuthHeader(cfg.clientId, cfg.clientSecret),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: body.toString(),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new PinterestApiError(`Pinterest token refresh respondió ${res.status}: ${text.slice(0, 240)}`, res.status);
  }
  return JSON.parse(text) as PinterestTokenResponse;
}

async function pinterestGetJson(
  accessToken: string,
  path: string,
  params: Record<string, string | undefined> = {},
): Promise<RawObj> {
  const url = new URL(`${PINTEREST_API_BASE}${path.startsWith("/") ? path : `/${path}`}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== "") url.searchParams.set(k, v);
  }

  const res = await fetchWithBackoff(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });

  const text = await res.text();
  if (!res.ok) {
    throw new PinterestApiError(`Pinterest API ${path} respondió ${res.status}: ${text.slice(0, 240)}`, res.status);
  }
  return JSON.parse(text) as RawObj;
}

export async function fetchPinterestUserAccount(accessToken: string): Promise<PinterestUserAccount> {
  const data = await pinterestGetJson(accessToken, "/user_account");
  const username = asStr(data.username) ?? "";
  return {
    id: asStr(data.id),
    username,
    profileImage: asStr(data.profile_image),
  };
}

/** Elige la mejor imagen disponible de un objeto `media.images` de Pinterest v5. */
export function pickBestPinterestImage(media: unknown): string | undefined {
  if (!media || typeof media !== "object") return undefined;
  const m = media as RawObj;
  const direct = asStr(m.image_cover_url);
  if (direct) return direct;

  const images = m.images;
  if (!images || typeof images !== "object") return undefined;
  const imgObj = images as RawObj;

  for (const key of ["1200x", "600x", "564x", "400x300", "150x150", "originals"]) {
    const entry = imgObj[key];
    if (entry && typeof entry === "object") {
      const url = asStr((entry as RawObj).url);
      if (url) return url;
    }
  }
  for (const entry of Object.values(imgObj)) {
    if (entry && typeof entry === "object") {
      const url = asStr((entry as RawObj).url);
      if (url) return url;
    }
  }
  return undefined;
}

export function mapPinterestBoardRow(row: RawObj): PinterestBoardItem | null {
  const id = asStr(row.id);
  const name = asStr(row.name);
  if (!id || !name) return null;

  const owner = row.owner && typeof row.owner === "object" ? (row.owner as RawObj) : undefined;
  const ownerUsername = asStr(owner?.username);
  const media = row.media && typeof row.media === "object" ? (row.media as RawObj) : undefined;
  const coverImageUrl =
    asStr(media?.image_cover_url) ??
    (Array.isArray(media?.pin_thumbnail_urls) ? asStr(media.pin_thumbnail_urls[0]) : undefined);

  const boardUrl =
    asStr(row.url) ??
    (ownerUsername ? `https://www.pinterest.com/${ownerUsername}/` : undefined);

  return {
    pinterestBoardId: id,
    name,
    description: asStr(row.description),
    coverImageUrl,
    boardUrl,
    ownerUsername,
    pinCount: asNum(row.pin_count),
  };
}

export function mapPinterestPinRow(row: RawObj): PinterestPinItem | null {
  const id = asStr(row.id);
  if (!id) return null;

  const media = row.media && typeof row.media === "object" ? (row.media as RawObj) : undefined;
  const mediaType = asStr(media?.media_type) ?? "image";

  return {
    pinterestPinId: id,
    pinterestBoardId: asStr(row.board_id),
    title: asStr(row.title),
    description: asStr(row.description),
    imageUrl: pickBestPinterestImage(media),
    destinationUrl: asStr(row.link),
    pinterestUrl: `https://www.pinterest.com/pin/${encodeURIComponent(id)}/`,
    mediaType,
    pinCreatedAt: asStr(row.created_at),
  };
}

export async function fetchPinterestBoardsPage(
  accessToken: string,
  options: { pageSize?: number; bookmark?: string } = {},
): Promise<{ items: PinterestBoardItem[]; bookmark: string | null }> {
  const pageSize = Math.min(250, Math.max(1, options.pageSize ?? 25));
  const data = await pinterestGetJson(accessToken, "/boards", {
    page_size: String(pageSize),
    bookmark: options.bookmark,
  });
  const rawItems = Array.isArray(data.items) ? data.items : [];
  const items = rawItems
    .filter((r): r is RawObj => Boolean(r && typeof r === "object"))
    .map(mapPinterestBoardRow)
    .filter((b): b is PinterestBoardItem => b !== null);
  return {
    items,
    bookmark: asStr(data.bookmark) ?? null,
  };
}

export async function fetchPinterestBoardPinsPage(
  accessToken: string,
  boardId: string,
  options: { pageSize?: number; bookmark?: string } = {},
): Promise<{ items: PinterestPinItem[]; bookmark: string | null }> {
  const pageSize = Math.min(250, Math.max(1, options.pageSize ?? 25));
  const data = await pinterestGetJson(
    accessToken,
    `/boards/${encodeURIComponent(boardId)}/pins`,
    {
      page_size: String(pageSize),
      bookmark: options.bookmark,
    },
  );
  const rawItems = Array.isArray(data.items) ? data.items : [];
  const items = rawItems
    .filter((r): r is RawObj => Boolean(r && typeof r === "object"))
    .map(mapPinterestPinRow)
    .filter((p): p is PinterestPinItem => p !== null);
  return {
    items,
    bookmark: asStr(data.bookmark) ?? null,
  };
}
