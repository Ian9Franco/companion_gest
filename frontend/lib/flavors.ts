/**
 * Sistema de Flavors (Marca Blanca sobre el motor base `companion`).
 * Incluye la colorimetría oficial de Palo Alto:
 * - Bordó ciruela: #4A1426
 * - Vino violáceo: #6B1F42
 * - Oliva:         #A09C3E
 * - Crema:         #EFE8D2
 * - Rosa empolvado:#D9A7A8
 */

export interface FlavorColors {
  primary: string;
  secondary: string;
  olive: string;
  cream: string;
  dustyRose: string;
}

export interface FlavorFeatures {
  /** Módulo de Comisiones y Honorarios — exclusivo para flavor Fanger */
  commissions: boolean;
  /** Estado independiente por plataforma en el Planificador (A realizar / Programado / Publicado) */
  perPlatformStatus: boolean;
  /** Contadores de producción PUB / DIS / VID por entregable */
  productionCounters: boolean;
  /** Chat en tiempo real y mensajes directos */
  teamChat: boolean;
  /** Recursos 2.0: artículos SOP internos con comentarios y fijado */
  internalWikiResources: boolean;
  /** Tareas internas o personales sin cliente obligatorio */
  allowInternalTasks: boolean;
}

export interface AgencyFlavor {
  id: string;
  baseProduct: string;
  agencyName: string;
  tagline: string;
  accentGradient: string;
  logoDarkBg: string;
  logoLightBg: string;
  favicon: string;
  colors: FlavorColors;
  services: string[];
  features: FlavorFeatures;
}

export const FLAVORS: Record<string, AgencyFlavor> = {
  "palo-alto": {
    id: "palo-alto",
    baseProduct: "companion",
    agencyName: "Palo Alto",
    tagline: "Marketing, Diseño & Desarrollo Web",
    accentGradient: "from-[#4A1426] via-[#6B1F42] to-[#D9A7A8]",
    logoDarkBg: "/flavors/paloalto/monograma.webp",
    logoLightBg: "/flavors/paloalto/logotipo.webp",
    favicon: "/flavors/paloalto/favicon.ico",
    colors: {
      primary: "#4A1426",
      secondary: "#6B1F42",
      olive: "#A09C3E",
      cream: "#EFE8D2",
      dustyRose: "#D9A7A8",
    },
    services: [
      "Diseño de Flyers",
      "Videos & Reels",
      "Diseño de Marca",
      "Gestión de Redes",
      "Meta & Google Ads",
      "Desarrollo Web",
      "Landing Pages",
      "E-Commerce & Mantenimiento",
    ],
    features: {
      commissions: true,
      perPlatformStatus: true,
      productionCounters: true,
      teamChat: true,
      internalWikiResources: true,
      allowInternalTasks: true,
    },
  },
  fanger: {
    id: "fanger",
    baseProduct: "companion",
    agencyName: "Fanger Design",
    tagline: "Marketing Digital, Diseño & Performance",
    accentGradient: "from-[#0F0F10] via-[#12367A] to-[#FACC15]",
    logoDarkBg: "/flavors/fanger/fanger_design_logo.jpg",
    logoLightBg: "/flavors/fanger/Logo-Fanger-Footer-black-V1.0-1.svg",
    favicon: "/flavors/fanger/favicon.ico",
    colors: {
      primary: "#0F0F10",
      secondary: "#12367A",
      olive: "#FACC15",
      cream: "#F8F8F7",
      dustyRose: "#E4E4E2",
    },
    services: [
      "Gestión de Redes",
      "Diseño Gráfico",
      "Videos & Reels",
      "Meta & Google Ads",
      "Email Marketing",
      "Desarrollo Web",
    ],
    features: {
      commissions: true,
      perPlatformStatus: true,
      productionCounters: true,
      teamChat: true,
      internalWikiResources: true,
      allowInternalTasks: true,
    },
  },
  companion: {
    id: "companion",
    baseProduct: "companion",
    agencyName: "Companion Base",
    tagline: "Espacio de trabajo general",
    accentGradient: "from-[#141413] via-[#3B82F6] to-[#B3C48A]",
    logoDarkBg: "/companion.jpg",
    logoLightBg: "/companion.jpg",
    favicon: "/favicon.ico",
    colors: {
      primary: "#141413",
      secondary: "#3B82F6",
      olive: "#B3C48A",
      cream: "#FAF8F3",
      dustyRose: "#F6C8E4",
    },
    services: [
      "Gestión de Proyectos",
      "Diseño",
      "Desarrollo",
      "Contenido",
    ],
    features: {
      commissions: true,
      perPlatformStatus: true,
      productionCounters: true,
      teamChat: true,
      internalWikiResources: true,
      allowInternalTasks: true,
    },
  },
};

export const ACTIVE_FLAVOR: AgencyFlavor = FLAVORS["companion"];

export function getFlavorById(id?: string | null): AgencyFlavor {
  if (id && FLAVORS[id]) return FLAVORS[id];
  return FLAVORS["companion"];
}

export function isValidFlavorId(id?: string | null): id is string {
  return Boolean(id && Object.prototype.hasOwnProperty.call(FLAVORS, id));
}

export function listConfiguredFlavors(): AgencyFlavor[] {
  return Object.values(FLAVORS);
}
