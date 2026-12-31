import type { NextConfig } from "next";
import { execSync } from "node:child_process";
import pkg from "./package.json";

/**
 * Versión semántica limpia visible en la sidebar (sin SHA pegado):
 * ej: `v0.6.0` (al llegar a 99 en el último dígito sube el segundo).
 */
function resolveAppVersion(): string {
  return `v${pkg.version}`;
}

/**
 * Referencia de build separada para mostrar rama/tipo y commit ID:
 * ej: `main · aa0a5da`.
 */
function resolveAppBuildRef(): string {
  const vercelBranch = process.env.VERCEL_GIT_COMMIT_REF?.trim();
  const vercelSha = process.env.VERCEL_GIT_COMMIT_SHA?.trim().slice(0, 7);
  if (vercelBranch && vercelSha) return `${vercelBranch} · ${vercelSha}`;
  if (vercelSha) return vercelSha;
  try {
    const localBranch = execSync("git rev-parse --abbrev-ref HEAD", {
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
    const localSha = execSync("git rev-parse --short=7 HEAD", {
      stdio: ["ignore", "pipe", "ignore"],
    })
      .toString()
      .trim();
    if (localBranch && localSha) return `${localBranch} · ${localSha}`;
    if (localSha) return localSha;
  } catch {
    // Sin git disponible en el entorno de build
  }
  return "";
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
  serverExternalPackages: ["sharp"],
  // NO habilitar `cacheComponents` ni `partialPrefetching` aquí: con Next 16 el primer tap/click
  // en `<Link prefetch>` puede quedar “en stall”. Precarga explícita en `lib/sectionPreload.ts`
  // + `router.prefetch` al hover (ver `SectionNavLink`) evita eso sin quitar animaciones.
  env: {
    NEXT_PUBLIC_APP_VERSION: resolveAppVersion(),
    NEXT_PUBLIC_APP_BUILD_REF: resolveAppBuildRef(),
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
