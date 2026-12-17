import type { Client, ClientDossier } from "@/lib/types";

export function formatDossierWebsitesSnapshot(
  client: Pick<Client, "websiteUrl">,
  dossier: Pick<ClientDossier, "websites">,
): string {
  const lines: string[] = [];
  const main = client.websiteUrl?.trim();
  if (main) lines.push(`principal: ${main}`);
  for (const w of dossier.websites ?? []) {
    const url = w.url?.trim();
    if (!url) continue;
    lines.push(`${w.label?.trim() || "sitio"}: ${url}`);
  }
  return lines.length > 0 ? lines.join("\n") : "(sin sitios web)";
}

export function formatDossierSocialsSnapshot(dossier: Pick<ClientDossier, "socialLinks">): string {
  const lines: string[] = [];
  for (const s of dossier.socialLinks ?? []) {
    const url = s.url?.trim();
    if (!url) continue;
    const name = s.label?.trim() || s.platform;
    lines.push(`${name}: ${url}`);
  }
  return lines.length > 0 ? lines.join("\n") : "(sin redes / plataformas)";
}