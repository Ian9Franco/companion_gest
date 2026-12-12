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
  },
};

export const ACTIVE_FLAVOR: AgencyFlavor = FLAVORS["palo-alto"];

export function getFlavorById(id?: string | null): AgencyFlavor {
  if (id && FLAVORS[id]) return FLAVORS[id];
  return FLAVORS["palo-alto"];
}
