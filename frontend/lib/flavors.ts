/**
 * Sistema de Flavors (Marca Blanca sobre el motor base `companion`).
 * Palo Alto es la primera agencia configurada sobre companion_gest.
 */

export interface AgencyFlavor {
  id: string;
  baseProduct: string;
  agencyName: string;
  tagline: string;
  accentGradient: string;
  logoDarkBg: string;
  logoLightBg: string;
  services: string[];
}

export const FLAVORS: Record<string, AgencyFlavor> = {
  "palo-alto": {
    id: "palo-alto",
    baseProduct: "companion",
    agencyName: "Palo Alto",
    tagline: "Marketing, Diseño & Desarrollo Web",
    accentGradient: "from-[#F6C8E4] via-[#FCE694] to-[#B3C48A]",
    logoDarkBg: "/flavors/paloalto/Monograma PA en marfil sobre borgoña.png",
    logoLightBg: "/flavors/paloalto/Logotipo PA en borgoña sobre marfil.png",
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
};

export const ACTIVE_FLAVOR: AgencyFlavor = FLAVORS["palo-alto"];
