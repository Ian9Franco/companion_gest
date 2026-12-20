import { getMetaApiVersion } from "@/lib/meta/config";
import { graphFetch, graphFetchObject } from "@/lib/meta/graph";

const GRAPH = "https://graph.facebook.com";

const MEDIA_FIELDS =
  "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp";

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
  instagram_business_account?: { id?: string };
};

export async function listPagesWithInstagram(
  token: string,
): Promise<{ pageId: string; pageName: string; igUserId: string }[]> {
  const url = graphUrl("me/accounts", {
    fields: "id,name,instagram_business_account",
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
    fields: MEDIA_FIELDS,
    limit: String(Math.min(Math.max(limit, 1), 25)),
  });
  const body = await graphFetch<OrganicMediaItem>(url, { token });
  return body.data ?? [];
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