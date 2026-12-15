import type { LucideIcon } from "lucide-react";
import {
  Cpu,
  DraftingCompass,
  HeartPulse,
  House,
  Shapes,
  Shirt,
  ShoppingBag,
  Utensils,
} from "lucide-react";
import { INDUSTRY_CATEGORIES } from "@/lib/types";

const INDUSTRY_MOTIFS = {
  Gastronomía: Utensils,
  Indumentaria: Shirt,
  Salud: HeartPulse,
  Propiedades: House,
  "Arquitectura & Diseño": DraftingCompass,
  "E-Commerce": ShoppingBag,
  "Tecnología & Fintech": Cpu,
  Otros: Shapes,
} satisfies Record<(typeof INDUSTRY_CATEGORIES)[number], LucideIcon>;

export function getIndustryMotifIcon(category?: string): LucideIcon {
  const clean = (category ?? "").trim();
  const match = INDUSTRY_CATEGORIES.find((industry) => industry === clean);
  if (match) return INDUSTRY_MOTIFS[match];
  return Shapes;
}