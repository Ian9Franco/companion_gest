import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const raw = execSync("git ls-files", { encoding: "utf8" });
const files = raw
  .trim()
  .split(/\r?\n/)
  .filter(
    (f) =>
      f &&
      !f.startsWith(".git/") &&
      !f.includes("node_modules") &&
      !/\.env/i.test(f) &&
      !/\.(pem|key|crt|p12|pfx)$/i.test(f),
  )
  .sort();

const TEXT_EXTS = new Set([
  "ts",
  "tsx",
  "js",
  "jsx",
  "mjs",
  "cjs",
  "css",
  "sql",
  "md",
  "txt",
  "json",
  "yml",
  "yaml",
  "html",
  "svg",
  "sh",
]);

function humanRole(relPath, ext, content) {
  const lower = relPath.toLowerCase();
  const base = path.posix.basename(relPath);

  // Extrae primer comentario JSDoc/descripción si existe y es legible
  let docLine = "";
  if (content && (ext === "ts" || ext === "tsx" || ext === "js" || ext === "mjs")) {
    const jsdoc = content.match(/\/\*\*([\s\S]{10,280}?)\*\//);
    if (jsdoc?.[1]) {
      const cleaned = jsdoc[1]
        .split(/\r?\n/)
        .map((l) => l.replace(/^\s*\*\s?/, "").trim())
        .filter((l) => l && !l.startsWith("@") && !l.startsWith("Generado con"))
        .slice(0, 2)
        .join(" ")
        .replace(/`/g, "");
      if (cleaned.length >= 16 && cleaned.length <= 200) docLine = cleaned;
    }
  }

  if (docLine) return docLine;

  if (lower.startsWith("supabase/migrations/")) {
    const readable = base
      .replace(/^\d+_/, "")
      .replace(/\.sql$/i, "")
      .replace(/[_-]+/g, " ");
    return `Migración de base de datos que configura o actualiza: ${readable}.`;
  }
  if (lower.includes("/app/api/mcp/")) {
    return "Parte del servidor MCP que conecta agentes de IA externos de forma segura y con permisos por agencia.";
  }
  if (lower.includes("/lib/mcp/")) {
    return "Lógica de seguridad, permisos y herramientas del servidor MCP para agentes de IA.";
  }
  if (lower.includes("/app/api/cron/")) {
    return "Tarea automática programada que corre en el servidor para sincronizar datos y verificar publicaciones.";
  }
  if (lower.includes("/app/api/meta/")) {
    return "Endpoint que consulta métricas, campañas y anuncios de Meta Ads (siempre en modo solo lectura).";
  }
  if (lower.includes("/app/api/drive/")) {
    return "Integración con Google Drive para explorar, subir y compartir archivos del equipo.";
  }
  if (lower.includes("/app/api/")) {
    return "Ruta del servidor (API) que procesa solicitudes internas de la app con validación de sesión.";
  }
  if (lower.includes("/components/tva/")) {
    return "Componente visual del monitor retro-futurista TVA que explica cómo funciona Companion Gest.";
  }
  if (lower.includes("/components/planner/")) {
    return "Interfaz del Planificador donde el equipo organiza publicaciones orgánicas y anuncios.";
  }
  if (lower.includes("/components/dynamicisland/")) {
    return "Pieza de la Dynamic Island superior (agenda del día, Spotify, atajos y estado de sincronización).";
  }
  if (lower.includes("/components/clients/")) {
    return "Vista o tarjeta de gestión de clientes, dossier 360°, anuncios y feed de Instagram.";
  }
  if (lower.includes("/components/ai/")) {
    return "Interfaz del Centro IA, prompts por cliente y conexión con agentes MCP.";
  }
  if (lower.includes("/components/layout/")) {
    return "Estructura principal de la app: barra lateral, barra superior, drawers y fondos animados.";
  }
  if (lower.includes("/components/ui/")) {
    return "Componente visual reutilizable (botones, paneles, modales y efectos compartidos).";
  }
  if (lower.includes("/lib/motion/")) {
    return "Reglas de animación física (Sólido / Liquid Glass) y empuje fluido de paneles laterales.";
  }
  if (lower.includes("/lib/meta/")) {
    return "Cálculos, caché y normalización de campañas, anuncios y audiencias de Meta Ads.";
  }
  if (lower.includes("/lib/media/")) {
    return "Optimización automática de imágenes a formato WebP liviano y sin metadatos privados.";
  }
  if (lower.includes("/app/(dashboard)/")) {
    return "Página principal dentro del panel del equipo (requiere haber iniciado sesión).";
  }
  if (lower.startsWith("docs/")) {
    return "Documentación y guías del proyecto pensadas para entender cada módulo y decisión técnica.";
  }
  if (lower.startsWith(".github/workflows/")) {
    return "Automatización en GitHub Actions (chequeos de calidad o sincronizaciones programadas).";
  }
  if (ext === "css") return "Estilos visuales, temas por agencia (flavors) y efectos Liquid Glass.";
  if (ext === "test" || lower.includes(".test.")) return "Prueba automática que verifica que el código funcione sin errores.";
  if (ext === "json") return "Archivo de configuración o datos estructurados del proyecto.";
  if (ext === "md" || ext === "txt") return "Guía o resumen legible sobre el funcionamiento del proyecto.";
  if (lower.startsWith("frontend/components/")) return "Bloque visual de la interfaz que ven y usan los miembros del equipo.";
  if (lower.startsWith("frontend/lib/")) return "Lógica interna, reglas de negocio y helpers compartidos.";
  return "Archivo de soporte o configuración general del sistema.";
}

function analyzeFile(relPath, ext) {
  let lines = 0;
  let bytes = 0;
  let summary = "";
  let traits = [];

  try {
    const stat = fs.statSync(relPath);
    bytes = stat.size;
    if (TEXT_EXTS.has(ext) && bytes <= 1_500_000) {
      const content = fs.readFileSync(relPath, "utf8");
      lines = content ? content.split(/\r?\n/).length : 0;
      summary = humanRole(relPath, ext, content);

      if (ext === "ts" || ext === "tsx" || ext === "js" || ext === "mjs") {
        if (/^\s*["']use client["'];/m.test(content)) traits.push("Interfaz interactiva (Cliente)");
        else if (relPath.includes("/app/api/")) traits.push("Servidor (API)");
        else if (relPath.includes("/app/")) traits.push("Servidor / Página");

        const exportsCount = (content.match(/\bexport\s+(?:default\s+)?(?:async\s+)?(?:function|const|class|type|interface)\b/g) || []).length;
        if (exportsCount > 0) traits.push(`${exportsCount} export${exportsCount === 1 ? "" : "s"}`);
        if (/\buseState\b|\buseEffect\b/.test(content)) traits.push("Estado reactivo");
        if (/\bsupabase\b/i.test(content)) traits.push("Base de datos");
        if (/\bframer-motion\b/.test(content)) traits.push("Animaciones");
        if (/\bfetch\(/.test(content)) traits.push("Conecta APIs");
      } else if (ext === "sql") {
        if (/create\s+table/i.test(content)) traits.push("Crea tabla");
        if (/create\s+policy/i.test(content)) traits.push("Seguridad RLS");
        if (/alter\s+table/i.test(content)) traits.push("Actualiza tabla");
        if (/create\s+(?:or\s+replace\s+)?function/i.test(content)) traits.push("Función SQL");
      } else if (ext === "css") {
        if (/data-glass-theme/.test(content)) traits.push("Liquid Glass");
        if (/data-flavor/.test(content)) traits.push("Multi-Flavor");
        if (/@container/.test(content)) traits.push("Responsive");
      } else if (ext === "md" || ext === "txt") {
        traits.push("Documentación");
      }
    } else {
      summary = humanRole(relPath, ext, "");
      if (["png", "jpg", "jpeg", "webp", "gif", "ico", "woff2"].includes(ext)) {
        traits.push("Recurso multimedia");
      }
    }
  } catch {
    summary = humanRole(relPath, ext, "");
  }

  return { lines, bytes, summary, traits: traits.slice(0, 4) };
}

function folderDescription(relPath) {
  const map = {
    "": "Raíz completa de Companion Gest: une la interfaz web, la base de datos segura y las automatizaciones.",
    frontend: "Toda la aplicación web que usa el equipo todos los días (Next.js + React + Tailwind).",
    "frontend/app": "Páginas, rutas y endpoints del servidor organizados por sección.",
    "frontend/app/api": "Puntos de conexión seguros entre la app, Supabase, Meta Ads, Drive y agentes MCP.",
    "frontend/components": "Piezas visuales reutilizables (Planificador, Dynamic Island, Clientes, TVA, etc.).",
    "frontend/lib": "Cerebro lógico de la app: permisos, caché, encriptación, animaciones y helpers.",
    supabase: "Configuración y migraciones de la base de datos PostgreSQL.",
    "supabase/migrations": "Historial ordenado de cambios de la base de datos y reglas de seguridad (RLS).",
    docs: "Documentación técnica y funcional para entender cada módulo.",
    ".github": "Automatizaciones en GitHub Actions (tests, lint y crons de sincronización).",
    scripts: "Utilidades para mantener versiones, README y metadatos actualizados.",
  };
  return map[relPath] || "Carpeta del proyecto que agrupa módulos relacionados.";
}

const root = {
  name: "companion_gest",
  path: "",
  kind: "dir",
  fileCount: 0,
  lines: 0,
  bytes: 0,
  summary: folderDescription(""),
  children: [],
};

function ensureDir(parent, name, fullPath) {
  let child = parent.children.find((c) => c.kind === "dir" && c.name === name);
  if (!child) {
    child = {
      name,
      path: fullPath,
      kind: "dir",
      fileCount: 0,
      lines: 0,
      bytes: 0,
      summary: folderDescription(fullPath),
      children: [],
    };
    parent.children.push(child);
  }
  return child;
}

let totalLines = 0;
let totalBytes = 0;

for (const file of files) {
  const parts = file.split("/");
  const dot = parts[parts.length - 1].lastIndexOf(".");
  const ext = dot > 0 ? parts[parts.length - 1].slice(dot + 1).toLowerCase() : "";
  const info = analyzeFile(file, ext);
  totalLines += info.lines;
  totalBytes += info.bytes;

  let curr = root;
  curr.fileCount += 1;
  curr.lines += info.lines;
  curr.bytes += info.bytes;
  let acc = "";
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    acc = acc ? `${acc}/${part}` : part;
    if (i === parts.length - 1) {
      curr.children.push({
        name: part,
        path: acc,
        kind: "file",
        ext,
        lines: info.lines,
        bytes: info.bytes,
        summary: info.summary,
        traits: info.traits,
      });
    } else {
      curr = ensureDir(curr, part, acc);
      curr.fileCount += 1;
      curr.lines += info.lines;
      curr.bytes += info.bytes;
    }
  }
}

function sortTree(node) {
  if (!node.children) return;
  node.children.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "dir" ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  for (const child of node.children) sortTree(child);
}
sortTree(root);

const stats = {
  totalFiles: files.length,
  totalLines,
  totalKB: Math.round(totalBytes / 1024),
  sqlMigrations: files.filter((f) => f.startsWith("supabase/migrations/") && f.endsWith(".sql")).length,
  frontendFiles: files.filter((f) => f.startsWith("frontend/")).length,
  docsFiles: files.filter((f) => f.startsWith("docs/")).length,
  apiRoutes: files.filter((f) => f.includes("/app/api/") && f.endsWith("route.ts")).length,
};

const outPath = path.resolve("frontend/lib/tva/tvaFileTreeData.ts");
const banner = `/**
 * Manifiesto estructural SOLO METADATA del repositorio (SIN código fuente ni secretos).
 * Incluye conteo de líneas, características y descripción legible para personas no técnicas.
 * Generado con \`node scripts/generate-tva-tree.mjs\`.
 */

export interface TvaTreeNode {
  name: string;
  path: string;
  kind: "dir" | "file";
  ext?: string;
  fileCount?: number;
  lines: number;
  bytes: number;
  summary: string;
  traits?: string[];
  children?: TvaTreeNode[];
}

export const TVA_ARCHIVE_STATS = ${JSON.stringify(stats, null, 2)} as const;

export const TVA_ARCHIVE_TREE: TvaTreeNode = ${JSON.stringify(root)};
`;

fs.writeFileSync(outPath, banner, "utf8");
console.log(
  `Generated ${outPath}: ${stats.totalFiles} files, ${stats.totalLines.toLocaleString("es-AR")} lines, ${stats.sqlMigrations} SQL migrations, ${stats.apiRoutes} API routes.`,
);
