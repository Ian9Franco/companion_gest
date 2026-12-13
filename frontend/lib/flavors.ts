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
    logoDarkBg: "/flavors/paloalto/Monograma PA en marfil sobre borgoña.png",
    logoLightBg: "/flavors/paloalto/Logotipo PA en borgoña sobre marfil.png",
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
      commissions: false,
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
    accentGradient: "from-[#0F172A] via-[#1E3A8A] to-[#3B82F6]",
    logoDarkBg: "/flavors/paloalto/Monograma PA en marfil sobre borgoña.png",
    logoLightBg: "/flavors/paloalto/Logotipo PA en borgoña sobre marfil.png",
    colors: {
      primary: "#0F172A",
      secondary: "#2563EB",
      olive: "#10B981",
      cream: "#F8FAFC",
      dustyRose: "#93C5FD",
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
    accentGradient: "from-[#FCE694] via-[#F6C8E4] to-[#C3D7F7]",
    logoDarkBg: "/flavors/paloalto/Monograma PA en marfil sobre borgoña.png",
    logoLightBg: "/flavors/paloalto/Logotipo PA en borgoña sobre marfil.png",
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
      commissions: false,
      perPlatformStatus: true,
      productionCounters: true,
      teamChat: true,
      internalWikiResources: true,
      allowInternalTasks: true,
    },
  },
};

export const ACTIVE_FLAVOR: AgencyFlavor = FLAVORS["palo-alto"];

export function getFlavorById(id?: string | null): AgencyFlavor {
  if (id && FLAVORS[id]) return FLAVORS[id];
  return FLAVORS["palo-alto"];
}
