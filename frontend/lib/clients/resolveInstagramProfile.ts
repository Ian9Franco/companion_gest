import type { Client, ClientDossier } from "@/lib/types";
import { normalizeInstagramUsername } from "@/lib/meta/organicMediaGraph";

export type ResolvedInstagramProfile = {
  username: string;
  profileUrl: string;
  source: "social_link" | "website";
};

function isInstagramPlatform(platform: string): boolean {
  return /instagram/i.test(platform.trim());
}

/** Busca URL de perfil IG en la ficha (redes digitales del dossier o sitio principal). */
export function resolveInstagramProfileFromClient(
  client: Pick<Client, "websiteUrl">,
  dossier: Pick<ClientDossier, "socialLinks">,
): ResolvedInstagramProfile | null {
  for (const link of dossier.socialLinks ?? []) {
    const url = link.url?.trim();
    if (!url) continue;
    if (isInstagramPlatform(link.platform) || /instagram\.com/i.test(url)) {
      const username = normalizeInstagramUsername(url);
      if (username) {
        return {
          username,
          profileUrl: `https://www.instagram.com/${username}/`,
          source: "social_link",
        };
      }
    }
  }

  const main = client.websiteUrl?.trim();
  if (main && /instagram\.com/i.test(main)) {
    const username = normalizeInstagramUsername(main);
    if (username) {
      return {
        username,
        profileUrl: `https://www.instagram.com/${username}/`,
        source: "website",
      };
    }
  }

  return null;
}