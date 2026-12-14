import { NextRequest, NextResponse } from "next/server";

export interface GiphyItem {
  id: string;
  title: string;
  previewUrl: string;
  url: string;
}

/**
 * Catálogo de reacciones de Giphy de respaldo cuando aún no se configuró GIPHY_API_KEY
 * en las variables de entorno del servidor. Al definir GIPHY_API_KEY, todas las consultas
 * usan la API oficial de Giphy (trending y search en tiempo real).
 */
const CURATED_GIFS: Array<GiphyItem & { tags: string[] }> = [
  {
    id: "3o7abKhOpu0NwenH3O",
    title: "Aplausos / Genial",
    previewUrl: "https://media.giphy.com/media/3o7abKhOpu0NwenH3O/200w.gif",
    url: "https://media.giphy.com/media/3o7abKhOpu0NwenH3O/giphy.gif",
    tags: ["aplausos", "genial", "bien", "clap", "bravo", "equipo", "festejo"],
  },
  {
    id: "111ebonMs90YLu",
    title: "Pulgar arriba / OK",
    previewUrl: "https://media.giphy.com/media/111ebonMs90YLu/200w.gif",
    url: "https://media.giphy.com/media/111ebonMs90YLu/giphy.gif",
    tags: ["ok", "listo", "si", "thumbs up", "dale", "perfecto", "aprobado"],
  },
  {
    id: "l0MYt5jPR6QX5pnqM",
    title: "Fiesta / Celebración",
    previewUrl: "https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/200w.gif",
    url: "https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif",
    tags: ["fiesta", "party", "celebracion", "office", "baile", "vamos", "viernes"],
  },
  {
    id: "xT9IgG50Fb7Mi0prBC",
    title: "Hola / Saludo",
    previewUrl: "https://media.giphy.com/media/xT9IgG50Fb7Mi0prBC/200w.gif",
    url: "https://media.giphy.com/media/xT9IgG50Fb7Mi0prBC/giphy.gif",
    tags: ["hola", "hello", "hi", "saludo", "buen dia", "equipo"],
  },
  {
    id: "26u4lOMA8JKSnL9Uk",
    title: "Listo / Terminado",
    previewUrl: "https://media.giphy.com/media/26u4lOMA8JKSnL9Uk/200w.gif",
    url: "https://media.giphy.com/media/26u4lOMA8JKSnL9Uk/giphy.gif",
    tags: ["listo", "done", "terminado", "completado", "entregado", "check"],
  },
  {
    id: "JIX9t2j0ZTN9S",
    title: "Trabajando a full",
    previewUrl: "https://media.giphy.com/media/JIX9t2j0ZTN9S/200w.gif",
    url: "https://media.giphy.com/media/JIX9t2j0ZTN9S/giphy.gif",
    tags: ["trabajando", "gato", "cat", "typing", "full", "urgente", "compu"],
  },
  {
    id: "3oriO0OEd9QIDdllqo",
    title: "Café / Mañana",
    previewUrl: "https://media.giphy.com/media/3oriO0OEd9QIDdllqo/200w.gif",
    url: "https://media.giphy.com/media/3oriO0OEd9QIDdllqo/giphy.gif",
    tags: ["cafe", "coffee", "mañana", "buenos dias", "despertar"],
  },
  {
    id: "l3q2K5jinAlChoCLS",
    title: "Sorprendido / Qué",
    previewUrl: "https://media.giphy.com/media/l3q2K5jinAlChoCLS/200w.gif",
    url: "https://media.giphy.com/media/l3q2K5jinAlChoCLS/giphy.gif",
    tags: ["que", "what", "sorpresa", "wow", "cliente", "cambio"],
  },
  {
    id: "5GoVLqeAOo6PK",
    title: "Emoción / Vamos",
    previewUrl: "https://media.giphy.com/media/5GoVLqeAOo6PK/200w.gif",
    url: "https://media.giphy.com/media/5GoVLqeAOo6PK/giphy.gif",
    tags: ["vamos", "emocion", "excited", "si", "yes", "crack", "feliz"],
  },
  {
    id: "3o6Zt481isNVuQI1l6",
    title: "Risa / Jaja",
    previewUrl: "https://media.giphy.com/media/3o6Zt481isNVuQI1l6/200w.gif",
    url: "https://media.giphy.com/media/3o6Zt481isNVuQI1l6/giphy.gif",
    tags: ["risa", "jaja", "lol", "haha", "gracioso", "funny"],
  },
  {
    id: "BPJmthQ3YRwD6QqcVD",
    title: "Salud / Gracias",
    previewUrl: "https://media.giphy.com/media/BPJmthQ3YRwD6QqcVD/200w.gif",
    url: "https://media.giphy.com/media/BPJmthQ3YRwD6QqcVD/giphy.gif",
    tags: ["gracias", "salud", "cheers", "brindis", "exito", "equipo"],
  },
  {
    id: "Is1O1TWV0LEJi",
    title: "Fuego / Épico",
    previewUrl: "https://media.giphy.com/media/Is1O1TWV0LEJi/200w.gif",
    url: "https://media.giphy.com/media/Is1O1TWV0LEJi/giphy.gif",
    tags: ["fuego", "fire", "epico", "top", "aplausos", "crack"],
  },
];

interface GiphyApiRecord {
  id: string;
  title?: string;
  images?: {
    fixed_width_small?: { url?: string };
    fixed_width?: { url?: string };
    downsized?: { url?: string };
    original?: { url?: string };
  };
}

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim();
  const limitRaw = Number(request.nextUrl.searchParams.get("limit") ?? "18");
  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 24) : 18;

  const apiKey = process.env.GIPHY_API_KEY || process.env.NEXT_PUBLIC_GIPHY_API_KEY || "";

  if (apiKey) {
    try {
      const endpoint = q
        ? `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(apiKey)}&q=${encodeURIComponent(q)}&limit=${limit}&rating=g&lang=es`
        : `https://api.giphy.com/v1/gifs/trending?api_key=${encodeURIComponent(apiKey)}&limit=${limit}&rating=g`;

      const res = await fetch(endpoint, { next: { revalidate: 120 } });
      if (res.ok) {
        const json = (await res.json()) as { data?: GiphyApiRecord[] };
        const items: GiphyItem[] = (json.data ?? [])
          .map((row) => {
            const previewUrl =
              row.images?.fixed_width_small?.url ||
              row.images?.fixed_width?.url ||
              row.images?.original?.url ||
              "";
            const url =
              row.images?.fixed_width?.url ||
              row.images?.downsized?.url ||
              row.images?.original?.url ||
              previewUrl;
            return {
              id: row.id,
              title: row.title || "GIF",
              previewUrl,
              url,
            };
          })
          .filter((item) => Boolean(item.url));

        return NextResponse.json({
          source: "giphy",
          needsApiKey: false,
          items,
        });
      }
    } catch {
      // Si Giphy falla por red o cuota, responde con el catálogo de respaldo
    }
  }

  const query = q.toLowerCase();
  const filtered = query
    ? CURATED_GIFS.filter(
        (g) =>
          g.title.toLowerCase().includes(query) ||
          g.tags.some((t) => t.includes(query))
      )
    : CURATED_GIFS;

  return NextResponse.json({
    source: "curated",
    needsApiKey: !apiKey,
    items: (filtered.length > 0 ? filtered : CURATED_GIFS).slice(0, limit).map(
      ({ id, title, previewUrl, url }) => ({ id, title, previewUrl, url })
    ),
  });
}
