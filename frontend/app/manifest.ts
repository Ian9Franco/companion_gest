import type { MetadataRoute } from "next";
import { ACTIVE_FLAVOR } from "@/lib/flavors";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${ACTIVE_FLAVOR.agencyName} · ${ACTIVE_FLAVOR.baseProduct}_gest`,
    short_name: ACTIVE_FLAVOR.agencyName,
    description:
      "Gestión de clientes, tareas, planificador, recursos y equipo.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF8F3",
    theme_color: "#121212",
    icons: [
      {
        src: ACTIVE_FLAVOR.logoDarkBg,
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: ACTIVE_FLAVOR.logoDarkBg,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
