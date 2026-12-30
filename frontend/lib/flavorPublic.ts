/**
 * Parte pública mínima del sistema de marca blanca.
 * NO contiene ids, nombres, logos ni colores de agencias/flavors reales
 * para que el bundle previo al login sea completamente neutro.
 */

export interface FlavorColors {
  primary: string;
  secondary: string;
  olive: string;
  cream: string;
  dustyRose: string;
}

export interface FlavorFeatures {
  commissions: boolean;
  perPlatformStatus: boolean;
  productionCounters: boolean;
  teamChat: boolean;
  internalWikiResources: boolean;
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

export const NEUTRAL_FLAVOR: AgencyFlavor = {
  id: "neutral",
  baseProduct: "companion",
  agencyName: "Companion",
  tagline: "Espacio de trabajo",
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
};
