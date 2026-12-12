import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Palo Alto · companion_gest",
    short_name: "Palo Alto",
    description:
      "Gestión de clientes, tareas, planificador, recursos y equipo para Palo Alto.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF8F3",
    theme_color: "#121212",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
    ],
  };
}
