import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Companion",
    short_name: "Companion",
    description:
      "Gestión de clientes, tareas, planificador, recursos y equipo.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF8F3",
    theme_color: "#121212",
    icons: [
      {
        src: "/companion.jpg",
        sizes: "192x192",
        type: "image/jpeg",
        purpose: "any",
      },
      {
        src: "/companion.jpg",
        sizes: "512x512",
        type: "image/jpeg",
        purpose: "maskable",
      },
    ],
  };
}
