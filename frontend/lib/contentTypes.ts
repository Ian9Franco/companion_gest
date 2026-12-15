import type { ContentType, TaskItem } from "@/lib/types";
import { CONTENT_TYPES } from "@/lib/types";

/** Nombres legibles para el cliente en informes PDF (sin siglas P/D/V). */
export const CONTENT_TYPE_CLIENT_LABELS: Record<string, string> = {
  Flyer: "Flyer",
  Foto: "Foto",
  Video: "Video",
  Diseño: "Diseño",
  Carrusel: "Carrusel",
  Álbum: "Álbum",
  Album: "Álbum",
  Carta: "Carta",
  Emailing: "Email / Emailing",
  Mailing: "Email / Emailing",
  Web: "Página web",
  Reel: "Reel",
  Historia: "Historia",
  Infografía: "Infografía",
  Anuncio: "Anuncio / pauta",
  Podcast: "Podcast / audio",
  Presentación: "Presentación",
  Logo: "Logo / branding",
  Otro: "Otro",
};

export function contentTypeClientLabel(value: string | undefined): string {
  const key = value?.trim();
  if (!key) return "Sin tipo";
  return CONTENT_TYPE_CLIENT_LABELS[key] ?? key;
}

const REPORT_TYPE_ORDER = [
  ...CONTENT_TYPES,
  "Mailing",
  "Album",
] as string[];

/** Conteo de piezas del informe PDF por tipo, ordenado para el PDF. */
export function buildContentTypeReportKpis(
  tasks: TaskItem[]
): { label: string; count: number }[] {
  const byLabel = new Map<string, number>();
  for (const t of tasks) {
    const label = contentTypeClientLabel(t.contentType);
    byLabel.set(label, (byLabel.get(label) ?? 0) + 1);
  }
  const ordered: { label: string; count: number }[] = [];
  const seen = new Set<string>();
  for (const typeKey of REPORT_TYPE_ORDER) {
    const label = contentTypeClientLabel(typeKey);
    if (seen.has(label) || !byLabel.has(label)) continue;
    seen.add(label);
    ordered.push({ label, count: byLabel.get(label)! });
  }
  for (const [label, count] of byLabel) {
    if (!seen.has(label)) ordered.push({ label, count });
  }
  return ordered;
}