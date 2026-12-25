import { getMetaApiVersion } from "@/lib/meta/config";
import { graphFetch, graphFetchObject } from "@/lib/meta/graph";

const GRAPH = "https://graph.facebook.com";

const MEDIA_FIELDS =
  "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count";
const DIRECT_MEDIA_FIELDS = `${MEDIA_FIELDS},children{id,media_type,media_url,thumbnail_url}`;

type RawOrganicMediaChild = {
  id?: string;
  media_type?: string;
  media_url?: string;
  thumbnail_url?: string;
};

type RawOrganicMediaItem = OrganicMediaItem & {
  children?: { data?: RawOrganicMediaChild[] };
};

export function normalizeOrganicMediaItem(raw: RawOrganicMediaItem): OrganicMediaItem {
  const children = raw.children?.data ?? [];
  const firstChild = children.find((c) => c.thumbnail_url || c.media_url);
  const thumbnail_url =
    raw.thumbnail_url ??
    raw.media_url ??
    firstChild?.thumbnail_url ??
    firstChild?.media_url;

  const isCarousel = raw.media_type === "CAROUSEL_ALBUM";
  const childUrls = isCarousel
    ? children
        .map((c) => c.media_url ?? c.thumbnail_url)
        .filter((u): u is string => Boolean(u))
    : [];
  const media_urls = raw.media_urls?.length
    ? raw.media_urls
    : childUrls.length > 0
      ? childUrls
      : undefined;

  const { children: _children, ...rest } = raw;
  return {
    ...rest,
    ...(thumbnail_url ? { thumbnail_url } : {}),
    ...(media_urls ? { media_urls } : {}),
  };
}

export type OrganicMediaItem = {
  id: string;
  media_type?: string;
  permalink?: string;
  thumbnail_url?: string;
  media_url?: string;
  /** URLs ordenadas de las diapositivas cuando la publicación es un carrusel. */
  media_urls?: string[];
  timestamp?: string;
  caption?: string;
  like_count?: number;
  comments_count?: number;
  shares_count?: number;
};

export type OrganicMediaPilotResult = {
  username: string;
  method: "direct_media" | "business_discovery" | "none";
  searcherIgUserId?: string;
  pageId?: string;
  pageName?: string;
  items: OrganicMediaItem[];
  pagesWithInstagram: { pageId: string; pageName: string; igUserId: string }[];
  hints: string[];
};

function graphUrl(path: string, params: Record<string, string> = {}): string {
  const version = getMetaApiVersion();
  const url = new URL(`${GRAPH}/${version}/${path.replace(/^\//, "")}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return url.toString();
}

/** Acepta @handle, URL de perfil o handle plano. */
export function normalizeInstagramUsername(input: string): string {
  let s = input.trim();
  if (/instagram\.com/i.test(s)) {
    const m = s.match(/instagram\.com\/([^/?#]+)/i);
    if (m?.[1]) s = m[1];
  }
  return s.replace(/^@/, "").replace(/\/$/, "");
}

type PageRow = {
  id?: string;
  name?: string;
  access_token?: string;
  instagram_business_account?: { id?: string; username?: string };
};

export type WelcomeMessageFlowRow = {
  id: string;
  name?: string;
  is_used_in_ad?: boolean;
  eligible_platforms?: string[];
  last_update_time?: string;
  welcome_message_sequence?: unknown;
};

export async function findAuthorizedPageForUsername(
  token: string,
  usernameInput: string,
): Promise<{
  pageId: string;
  pageName: string;
  pageAccessToken: string;
  igUserId?: string;
  igUsername?: string;
} | null> {
  const target = normalizeInstagramUsername(usernameInput).toLowerCase();
  if (!target) return null;
  const url = graphUrl("me/accounts", {
    fields: "id,name,access_token,instagram_business_account{id,username}",
    limit: "100",
  });
  const body = await graphFetch<PageRow>(url, { token });
  for (const row of body.data ?? []) {
    const igUsername = row.instagram_business_account?.username?.trim().toLowerCase();
    if (row.id && igUsername && igUsername === target) {
      return {
        pageId: row.id,
        pageName: row.name ?? row.id,
        pageAccessToken: row.access_token || token,
        igUserId: row.instagram_business_account?.id,
        igUsername: row.instagram_business_account?.username,
      };
    }
  }
  return null;
}

/**
 * Obtiene historias activas (últimas 24 h) directo desde Meta Graph API
 * para evitar consumir cuota de InstaGapi/Apify cuando el cliente está
 * autorizado en el token del flavor.
 */
export async function fetchIgStoriesByUsername(
  token: string,
  usernameInput: string,
): Promise<{
  matched: boolean;
  pageId?: string;
  igUserId?: string;
  stories: OrganicMediaItem[];
}> {
  const page = await findAuthorizedPageForUsername(token, usernameInput);
  if (!page?.igUserId) {
    return { matched: false, stories: [] };
  }
  const url = graphUrl(`${page.igUserId}/stories`, {
    fields: MEDIA_FIELDS,
    limit: "50",
  });
  const body = await graphFetch<RawOrganicMediaItem>(url, { token });
  return {
    matched: true,
    pageId: page.pageId,
    igUserId: page.igUserId,
    stories: (body.data ?? []).map(normalizeOrganicMediaItem),
  };
}

/**
 * Obtiene feed reciente (`media`) e historias activas (`stories`) directo desde
 * Meta Graph API para clientes autorizados en el token del flavor (0 cuota de Apify/InstaGapi).
 */
export async function fetchIgMediaAndStoriesByUsername(
  token: string,
  usernameInput: string,
  options: { postsLimit?: number; includeStories?: boolean } = {},
): Promise<{
  matched: boolean;
  pageId?: string;
  igUserId?: string;
  posts: OrganicMediaItem[];
  stories: OrganicMediaItem[];
}> {
  const page = await findAuthorizedPageForUsername(token, usernameInput);
  if (!page?.igUserId) {
    return { matched: false, posts: [], stories: [] };
  }
  const postsLimit = Math.min(Math.max(options.postsLimit ?? 4, 1), 25);
  const posts = await fetchIgMediaDirect(token, page.igUserId, postsLimit);
  let stories: OrganicMediaItem[] = [];
  if (options.includeStories !== false) {
    const storiesUrl = graphUrl(`${page.igUserId}/stories`, {
      fields: MEDIA_FIELDS,
      limit: "50",
    });
    const body = await graphFetch<RawOrganicMediaItem>(storiesUrl, { token }).catch(() => ({
      data: [] as RawOrganicMediaItem[],
    }));
    stories = (body.data ?? []).map(normalizeOrganicMediaItem);
  }
  return {
    matched: true,
    pageId: page.pageId,
    igUserId: page.igUserId,
    posts,
    stories,
  };
}

/**
 * Lee las plantillas guardadas de Conversaciones (`welcome_message_flows`)
 * de la Página asociada al usuario de Instagram del cliente.
 */
export async function fetchPageWelcomeMessageFlowsByUsername(
  token: string,
  usernameInput: string,
): Promise<{
  matched: boolean;
  pageId?: string;
  pageName?: string;
  flows: WelcomeMessageFlowRow[];
}> {
  const page = await findAuthorizedPageForUsername(token, usernameInput);
  if (!page) {
    return { matched: false, flows: [] };
  }
  const url = graphUrl(`${page.pageId}/welcome_message_flows`, {
    fields: "id,name,is_used_in_ad,eligible_platforms,last_update_time,welcome_message_sequence",
    limit: "50",
  });
  const body = await graphFetch<WelcomeMessageFlowRow>(url, {
    token: page.pageAccessToken,
  });
  return {
    matched: true,
    pageId: page.pageId,
    pageName: page.pageName,
    flows: body.data ?? [],
  };
}

export async function listPagesWithInstagram(
  token: string,
): Promise<{ pageId: string; pageName: string; igUserId: string }[]> {
  const url = graphUrl("me/accounts", {
    fields: "id,name,access_token,picture{url},instagram_business_account{id,username,profile_picture_url}",
    limit: "50",
  });
  const body = await graphFetch<PageRow>(url, { token });
  const out: { pageId: string; pageName: string; igUserId: string }[] = [];
  for (const row of body.data ?? []) {
    const igId = row.instagram_business_account?.id;
    if (row.id && igId) {
      out.push({
        pageId: row.id,
        pageName: row.name ?? row.id,
        igUserId: igId,
      });
    }
  }
  return out;
}

export async function fetchIgMediaDirect(
  token: string,
  igUserId: string,
  limit: number,
): Promise<OrganicMediaItem[]> {
  const url = graphUrl(`${igUserId}/media`, {
    fields: DIRECT_MEDIA_FIELDS,
    limit: String(Math.min(Math.max(limit, 1), 25)),
  });
  const body = await graphFetch<RawOrganicMediaItem>(url, { token });
  return (body.data ?? []).map(normalizeOrganicMediaItem);
}

type BusinessDiscoveryBody = {
  business_discovery?: {
    id?: string;
    username?: string;
    media?: { data?: OrganicMediaItem[] };
  };
};

export async function fetchIgMediaBusinessDiscovery(
  token: string,
  searcherIgUserId: string,
  username: string,
  limit: number,
): Promise<OrganicMediaItem[]> {
  const safeUser = username.replace(/[(){}]/g, "");
  const cap = Math.min(Math.max(limit, 1), 25);
  const fields = `business_discovery.username(${safeUser}){id,username,media.limit(${cap}){${MEDIA_FIELDS}}}`;
  const url = graphUrl(searcherIgUserId, { fields });
  const body = await graphFetchObject<BusinessDiscoveryBody>(url, { token });
  return body.business_discovery?.media?.data ?? [];
}

/**
 * Piloto: intenta direct media en cada IG del token y Business Discovery por username.
 */
export async function pilotFetchInstagramMedia(
  token: string,
  usernameInput: string,
  options: { limit?: number; preferredSearcherIgUserId?: string } = {},
): Promise<OrganicMediaPilotResult> {
  const username = normalizeInstagramUsername(usernameInput);
  const limit = options.limit ?? 4;
  const hints: string[] = [];
  const pagesWithInstagram = await listPagesWithInstagram(token).catch((e) => {
    hints.push(
      `me/accounts falló: ${e instanceof Error ? e.message : String(e)}. El System User puede no tener Pages asignadas o faltan permisos pages_* / instagram_*.`,
    );
    return [];
  });

  const searchers: { igUserId: string; pageId?: string; pageName?: string }[] = [];
  if (options.preferredSearcherIgUserId?.trim()) {
    searchers.push({ igUserId: options.preferredSearcherIgUserId.trim() });
  }
  for (const p of pagesWithInstagram) {
    if (!searchers.some((s) => s.igUserId === p.igUserId)) {
      searchers.push({
        igUserId: p.igUserId,
        pageId: p.pageId,
        pageName: p.pageName,
      });
    }
  }

  if (searchers.length === 0) {
    hints.push(
      "Configurá META_ORGANIC_IG_USER_ID (IG Business Account ID de una cuenta autorizada) o asigná Pages con Instagram al System User en Business Manager.",
    );
    return {
      username,
      method: "none",
      items: [],
      pagesWithInstagram,
      hints,
    };
  }

  for (const s of searchers) {
    try {
      const discovered = await fetchIgMediaBusinessDiscovery(
        token,
        s.igUserId,
        username,
        limit,
      );
      if (discovered.length > 0) {
        return {
          username,
          method: "business_discovery",
          searcherIgUserId: s.igUserId,
          pageId: s.pageId,
          pageName: s.pageName,
          items: discovered.slice(0, limit),
          pagesWithInstagram,
          hints,
        };
      }
    } catch (e) {
      hints.push(
        `business_discovery desde IG ${s.igUserId}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  for (const s of searchers) {
    try {
      const direct = await fetchIgMediaDirect(token, s.igUserId, limit);
      if (direct.length > 0) {
        hints.push(
          "Se usó media directa del IG vinculado al token; confirmá que sea la misma cuenta que el @ objetivo.",
        );
        return {
          username,
          method: "direct_media",
          searcherIgUserId: s.igUserId,
          pageId: s.pageId,
          pageName: s.pageName,
          items: direct.slice(0, limit),
          pagesWithInstagram,
          hints,
        };
      }
    } catch (e) {
      hints.push(
        `media directa IG ${s.igUserId}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  hints.push(
    "Si solo tenés ads_read, agregá permisos de Instagram Graph (instagram_basic, pages_read_engagement) y asigná la Page al System User.",
  );

  return {
    username,
    method: "none",
    items: [],
    pagesWithInstagram,
    hints,
  };
}