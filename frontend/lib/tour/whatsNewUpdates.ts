import type { TourStep } from "@/lib/tour/tourSteps";

export const WHATS_NEW_START_EVENT = "companion:start-whats-new";

export function startWhatsNewTour() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(WHATS_NEW_START_EVENT));
  }
}

export interface WhatsNewRelease {
  /** Identificador único de la actualización visual (cambiar para volver a mostrar el tour). */
  id: string;
  date: string;
  label: string;
  /** Solo novedades visuales / funcionales visibles para el equipo (no bugs ni backend). */
  steps: TourStep[];
}

/**
 * Changelog interactivo visual de Companion Gest.
 * Agregar una entrada nueva al principio solo cuando haya una mejora visual o funcional relevante.
 */
export const WHATS_NEW_RELEASES: WhatsNewRelease[] = [
  {
    id: "2027-01-01-tareas-equipo-y-rendimiento",
    date: "2027-01-01",
    label: "Tareas 2 columnas, Equipo, MCP y carga rápida",
    steps: [
      {
        id: "views",
        route: "/tasks",
        section: "Novedad · 1 ene",
        title: "Detalle de tarea en sidebar derecha",
        body: "Las tarjetas girables se mantienen para vista rápida. Al abrir una tarea se despliega una sidebar lateral con brief fijo, subtareas con progreso automático, actividad filtrable (Todos / Comentarios / Cambios), respuestas en 1 línea, imágenes WebP con Ctrl+V y botón Enviar a Planificador.",
        mobileBody: "Brief fijo, subtareas automáticas, actividad filtrable e imágenes WebP en el panel lateral de cada tarea.",
      },
      {
        id: "channels",
        route: "/team",
        section: "Novedad · 1 ene",
        title: "Equipo: Esperando revisión y carga por miembro",
        body: "Ahora Equipo muestra la bandeja «Esperando revisión» para aprobar o pedir cambios en 1 clic, junto con la carga real por integrante (en curso, revisión, vencidas y completadas).",
        mobileBody: "Aprobá o pedí cambios desde «Esperando revisión» y consultá la carga del equipo.",
      },
      {
        id: "dossier",
        route: "/clients",
        section: "Novedad · 1 ene",
        title: "Clientes y Planificador mucho más fluidos",
        body: "Agregamos pre-indexado en memoria y lazy load progresivo al ver todos los clientes (Clientes y Planificador) y diferimos los fondos canvas ASCII fuera de pantalla para eliminar caídas de frames.",
      },
    ],
  },
  {
    id: "2026-12-31-planificador-smart-y-liquid-island",
    date: "2026-12-31",
    label: "Planificador Smart, Dynamic Island Liquid y más",
    steps: [
      {
        id: "island",
        route: "/",
        section: "Novedad · 31 dic",
        title: "Dynamic Island cristalina (Liquid Glass)",
        body: "Con Liquid Glass activo, la Dynamic Island y el satélite de Spotify adoptan el mismo acabado transparente, brillo superior y sombra suave de la navbar móvil, con animaciones adaptativas.",
        mobileBody: "La isla adopta el acabado Liquid Glass cristalino de la navbar móvil.",
      },
      {
        id: "scope",
        route: "/planner",
        section: "Novedad · 31 dic",
        title: "Planificador Smart: Orgánico vs Anuncio",
        body: "Ahora podés alternar rápido entre Orgánico y Anuncio (Pauta) con su propio dropdown. Usá el botón Pautar en un post para elegir campaña/conjunto de Meta (Tráfico e Interacción primero) y saltar directo al Campaign Manager.",
      },
      {
        id: "dossier",
        route: "/clients",
        section: "Novedad · 31 dic",
        title: "Verificación automática y banners con Reel",
        body: "El Planificador detecta publicaciones y anuncios reales (Auto OK, sugerencias en 1 clic y alertas Sin detectar). Además, los banners de clientes ahora lucen mucho mejor el último Reel.",
      },
      {
        id: "library",
        route: "/resources",
        section: "Novedad · 31 dic",
        title: "Recursos optimizados e Historial completo",
        body: "Las imágenes de SOPs se optimizan automáticamente a WebP liviano, se guarda el autor real en Recursos y el Historial lateral ya muestra todos los cambios del flavor.",
      },
    ],
  },
  {
    id: "2026-12-31-centro-ia-y-skills-v2",
    date: "2026-12-31",
    label: "Centro IA, Skills compartidas y MCP en vivo",
    steps: [
      {
        id: "island",
        route: "/",
        section: "Novedad · 31 dic",
        title: "Bienvenido a Centro IA",
        body: "El viejo Estudio de Prompts evolucionó a Centro IA: desde el dock lateral o la isla ahora accedés a Prompts, Collage PNG, Tokens MCP, Canal Agentes y Skills en un solo lugar.",
        mobileBody: "Abrí Centro IA para usar Prompts, Tokens MCP, Canal Agentes y Skills desde un solo lugar.",
      },
      {
        id: "dossier",
        route: "/clients",
        section: "Novedad · 31 dic",
        title: "IG, Competencia y ROAS en vivo",
        body: "Las miniaturas de Instagram se guardan en Storage para no expirar. Además, los agentes MCP ya comparan creativos, alertas Meta (mes vs. mes) y estiman el ticket promedio del e-commerce.",
      },
      {
        id: "create",
        route: "/",
        section: "Novedad · 31 dic",
        title: "Skills personales y compartidas",
        body: "Sumamos 14 skills base por defecto y una pestaña Skills para crear las tuyas (privadas o compartidas), publicarlas en el Canal Agentes y clonar las de tus compañeros.",
      },
      {
        id: "library",
        route: "/resources",
        section: "Novedad · 31 dic",
        title: "Dar OK, Solapas y Comisiones",
        body: "También siguen listas las mejoras de Dar OK con fechas automáticas, Solapas y Exportar en clientes, progreso 0–100% en tareas y Comisiones por tarifa fija con CSV/PDF.",
      },
    ],
  },
  {
    id: "2026-12-31-mcp-solapas-equipo-comisiones",
    date: "2026-12-31",
    label: "Canal Agentes MCP, Solapas, Dar OK y Comisiones",
    steps: [
      {
        id: "island",
        route: "/",
        section: "Novedad · 31 dic",
        title: "Canal Agentes MCP",
        body: "Conectá agentes externos con tokens seguros y usá el canal oculto de agentes para coordinar tareas y mensajes sin ensuciar la vista del equipo.",
        mobileBody: "Abrí la isla para acceder al Estudio IA y gestionar tokens y Canal Agentes MCP.",
      },
      {
        id: "dossier",
        route: "/clients",
        section: "Novedad · 31 dic",
        title: "Solapas, Exportar y filtro Humanos / Agentes",
        body: "Ahora podés configurar solapas personalizadas por cliente, exportar el dossier a medida y filtrar el historial entre cambios humanos y de agentes.",
      },
      {
        id: "library",
        route: "/resources",
        section: "Novedad · 31 dic",
        title: "Dar OK y fechas automáticas",
        body: "Confirmá lectura en tiempo real con el botón Dar OK. Los comentarios se agrupan automáticamente por día y hora sin insertar fechas a mano.",
      },
      {
        id: "create",
        route: "/",
        section: "Novedad · 31 dic",
        title: "Progreso 0–100% y Comisiones con export",
        body: "Las tareas ahora tienen barra de progreso 0–100%. Además, Comisiones suma resumen claro por tarifa unitaria fija (Publicaciones, Diseño, Video + Adicionales) y exportación limpia.",
      },
    ],
  },
  {
    id: "2026-12-30-ai-collage-y-feed",
    date: "2026-12-30",
    label: "Estudio IA, Collage PNG y Feed de Competencia",
    steps: [
      {
        id: "island",
        route: "/",
        section: "Novedad · 30 dic",
        title: "Estudio IA y Chat directo",
        body: "Ahora podés combinar varias intenciones en un mismo prompt (ej. Diagnóstico + Mejoras + Creativos). Tareas, estrategia y notas arrancan opcionales para no generar ruido.",
        mobileBody: "Abrí la isla para acceder al Chat IA directo o al Estudio de Prompts con intenciones combinables.",
      },
      {
        id: "dossier",
        route: "/clients",
        section: "Novedad · 30 dic",
        title: "Collage PNG 2× y Carruseles",
        body: "En el Estudio de Prompts (con Creativos o Competencia activos) podés copiar o descargar grillas 4:5 en alta nitidez, con likes, comentarios y caption. En modo Carruseles arma 1 página por perfil.",
      },
      {
        id: "scope",
        route: "/",
        section: "Novedad · 30 dic",
        title: "Competencia en el celular y orden aleatorio",
        body: "El celular del inicio ahora también muestra feed y stories de competencia. El tab Feed mezcla las publicaciones al azar en cada visita respetando cada carrusel completo.",
      },
    ],
  },
];

const STORAGE_PREFIX = "companion:whats-new-seen:v1";

function storageKey(userId?: string | null): string {
  return userId ? `${STORAGE_PREFIX}:${userId}` : STORAGE_PREFIX;
}

export function getLatestWhatsNewRelease(): WhatsNewRelease | null {
  return WHATS_NEW_RELEASES[0] ?? null;
}

export function getUnseenWhatsNewRelease(userId?: string | null): WhatsNewRelease | null {
  if (typeof window === "undefined") return null;
  const latest = getLatestWhatsNewRelease();
  if (!latest) return null;
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (raw === latest.id) return null;
    return latest;
  } catch {
    return null;
  }
}

export function markWhatsNewSeen(releaseId: string, userId?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey(userId), releaseId);
  } catch {
    /* ignore storage quota */
  }
}
