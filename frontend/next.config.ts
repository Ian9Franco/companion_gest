import type { NextConfig } from "next";
import { execSync } from "node:child_process";
import pkg from "./package.json";

/**
 * Calcula la versión visible en la sidebar automáticamente en cada build / push a main:
 * - Usa `package.json` (`0.3.0`) + SHA corto de `VERCEL_GIT_COMMIT_SHA` (en Vercel)
 *   o `git rev-parse --short HEAD` (en local), ej: `v0.3.0+935c41c`.
 */
function resolveAppVersion(): string {
  const base = `v${pkg.version}`;
  const vercelSha = process.env.VERCEL_GIT_COMMIT_SHA?.trim().slice(0, 7);
  if (vercelSha) return `${base}+${vercelSha}`;
  try {
    const localSha = execSync("git rev-parse --short=7 HEAD", {
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
    if (localSha) return `${base}+${localSha}`;
  } catch {
    // Sin git disponible en el entorno de build
  }
  return base;
}

/** Mock estático opt-in: NEXT_PUBLIC_ENABLE_MOCK_DATA, NEXT_PUBLIC_MOCK_DATA o MOCK_DATA. */
function resolveEnableMockData(): string {
  const direct = process.env.NEXT_PUBLIC_ENABLE_MOCK_DATA?.trim();
  if (direct === "true" || direct === "false") return direct;
  if (process.env.NEXT_PUBLIC_MOCK_DATA?.trim() === "true") return "true";
  if (process.env.MOCK_DATA?.trim() === "true") return "true";
  return "false";
}

const nextConfig: NextConfig = {
  // NO habilitar `cacheComponents` ni `partialPrefetching` aquí: con Next 16 el primer tap/click
  // en `<Link>` puede quedar “en stall” (sin navegar) hasta un segundo intento. El prefetch
  // por defecto del App Router y la viewCache en memoria (`lib/viewCache.ts`) son suficientes.
  env: {
    NEXT_PUBLIC_APP_VERSION: resolveAppVersion(),
    NEXT_PUBLIC_ENABLE_MOCK_DATA: resolveEnableMockData(),
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
