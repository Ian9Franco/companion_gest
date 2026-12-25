import { PaletteKey } from "@/lib/types";

export interface ShowcaseItem {
  id: string;
  clientId: string;
  clientName: string;
  clientInitials: string;
  palette: PaletteKey;
  kind: "story" | "post" | "reel";
  mediaType: "image" | "video";
  mediaUrl: string;
  /** Miniatura opcional para videos/reels mientras cargan. */
  posterUrl?: string;
  caption?: string;
  /** Fecha/hora ISO de publicación. */
  publishedAt: string;
  /** Etiqueta legible (hora si es hoy, fecha + hora si es reciente). */
  publishedLabel: string;
  isToday: boolean;
  href: string;
  /** Conteos opcionales si Meta o Apify los incluyen en el cache. */
  likeCount?: number;
  commentsCount?: number;
  sharesCount?: number;
}

function makeCardSvg(opts: {
  bg1: string;
  bg2: string;
  accent: string;
  ink: string;
  kicker: string;
  headline: string;
  sub: string;
  badge: string;
}): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 540 960" width="540" height="960">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${opts.bg1}"/>
      <stop offset="100%" stop-color="${opts.bg2}"/>
    </linearGradient>
  </defs>
  <rect width="540" height="960" fill="url(#g)"/>
  <circle cx="465" cy="175" r="145" fill="${opts.accent}" opacity="0.22"/>
  <circle cx="75" cy="795" r="190" fill="${opts.accent}" opacity="0.16"/>
  <rect x="48" y="310" width="444" height="320" rx="34" fill="#ffffff" opacity="0.48"/>
  <rect x="78" y="346" width="132" height="34" rx="17" fill="${opts.ink}" opacity="0.9"/>
  <text x="144" y="368" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="700" fill="#ffffff" text-anchor="middle" letter-spacing="0.06em">${opts.badge}</text>
  <text x="78" y="428" font-family="system-ui, -apple-system, sans-serif" font-size="18" font-weight="700" fill="${opts.ink}" opacity="0.68" letter-spacing="0.08em">${opts.kicker}</text>
  <text x="78" y="492" font-family="Georgia, serif" font-size="44" font-weight="700" fill="${opts.ink}">${opts.headline}</text>
  <text x="78" y="548" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="500" fill="${opts.ink}" opacity="0.78">${opts.sub}</text>
</svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

/**
 * Datos de prueba (Fase 1) con la misma forma que tendrá la integración real
 * con `client_instagram_organic_cache` en la Fase 2.
 */
export const SHOWCASE_MOCK_ITEMS: ShowcaseItem[] = [
  {
    id: "mock-palo-alto-story",
    clientId: "palo-alto",
    clientName: "Palo Alto",
    clientInitials: "PA",
    palette: "sky",
    kind: "story",
    mediaType: "image",
    mediaUrl: makeCardSvg({
      bg1: "#DCE8F7",
      bg2: "#C2D8F2",
      accent: "#1B4799",
      ink: "#102342",
      kicker: "DESTACADO",
      headline: "Nuevo ingreso",
      sub: "Lanzamiento de temporada",
      badge: "HISTORIA",
    }),
    caption: "Primer vistazo de la cápsula de verano disponible hoy.",
    publishedAt: "2026-12-24T14:20:00-03:00",
    publishedLabel: "Hoy · 14:20",
    isToday: true,
    href: "/clients",
  },
  {
    id: "mock-mamba-post",
    clientId: "mamba-club",
    clientName: "Mamba Club",
    clientInitials: "MA",
    palette: "amber",
    kind: "post",
    mediaType: "image",
    mediaUrl: makeCardSvg({
      bg1: "#FBE5C8",
      bg2: "#F6CE9B",
      accent: "#7A3412",
      ink: "#2D180A",
      kicker: "AGENDA SEMANAL",
      headline: "Entrenamientos",
      sub: "Horarios especiales de cierre",
      badge: "POST",
    }),
    caption: "Grilla actualizada de la semana y últimos cupos.",
    publishedAt: "2026-12-24T12:05:00-03:00",
    publishedLabel: "Hoy · 12:05",
    isToday: true,
    href: "/clients",
  },
  {
    id: "mock-ciervo-story",
    clientId: "ciervo-negro",
    clientName: "Ciervo Negro",
    clientInitials: "CN",
    palette: "rose",
    kind: "story",
    mediaType: "image",
    mediaUrl: makeCardSvg({
      bg1: "#F6D9E2",
      bg2: "#EDC0D0",
      accent: "#6B1D36",
      ink: "#2A0F19",
      kicker: "PRODUCCIÓN",
      headline: "Detrás de escena",
      sub: "Sesión en estudio · Reel",
      badge: "HISTORIA",
    }),
    caption: "Material de backstage subido al cierre de la jornada.",
    publishedAt: "2026-12-24T10:45:00-03:00",
    publishedLabel: "Hoy · 10:45",
    isToday: true,
    href: "/clients",
  },
  {
    id: "mock-gustavo-post",
    clientId: "gustavo-aldana",
    clientName: "Gustavo Aldana",
    clientInitials: "GA",
    palette: "sage",
    kind: "post",
    mediaType: "image",
    mediaUrl: makeCardSvg({
      bg1: "#DCE8D1",
      bg2: "#C2D8B2",
      accent: "#2D5224",
      ink: "#162912",
      kicker: "OPORTUNIDAD",
      headline: "Casa en esquina",
      sub: "3 ambientes · Patio amplio",
      badge: "POST",
    }),
    caption: "Ficha destacada con recorrida en fotos y ubicación.",
    publishedAt: "2026-12-24T09:15:00-03:00",
    publishedLabel: "Hoy · 09:15",
    isToday: true,
    href: "/clients",
  },
  {
    id: "mock-dormilindo-story",
    clientId: "dormilindo",
    clientName: "Dormilindo",
    clientInitials: "DO",
    palette: "lavender",
    kind: "story",
    mediaType: "image",
    mediaUrl: makeCardSvg({
      bg1: "#E4DDF8",
      bg2: "#CFC3F2",
      accent: "#47318A",
      ink: "#1E143B",
      kicker: "PROMO ACTIVA",
      headline: "Envío sin cargo",
      sub: "Compras web seleccionadas",
      badge: "HISTORIA",
    }),
    caption: "Recordatorio automático de campaña vigente en la tienda.",
    publishedAt: "2026-12-24T08:30:00-03:00",
    publishedLabel: "Hoy · 08:30",
    isToday: true,
    href: "/clients",
  },
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Selecciona hasta `max` piezas (1 por cliente, al azar, sin repetir).
 * Si no hay piezas de hoy, toma las más recientes (con su fecha).
 */
export function pickShowcaseQueue(items: ShowcaseItem[], max = 5): ShowcaseItem[] {
  if (!items.length) return [];
  const todayItems = items.filter((item) => item.isToday);
  const pool =
    todayItems.length > 0
      ? todayItems
      : [...items].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));

  const byClient = new Map<string, ShowcaseItem>();
  for (const item of shuffle(pool)) {
    if (!byClient.has(item.clientId)) {
      byClient.set(item.clientId, item);
    }
    if (byClient.size >= max) break;
  }

  return Array.from(byClient.values());
}
