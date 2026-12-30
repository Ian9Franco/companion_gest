#!/usr/bin/env node
/**
 * Generates `llms.txt` and `llms-full.txt` at the repo root and in `frontend/public/`
 * so LLMs given a single URL can read the full project architecture, TVA pipeline graph,
 * and technical documentation (excluding sensitive/ignored paths such as `docs/env/`).
 *
 * Usage:
 *   node scripts/generate-llms-txt.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const REPO_RAW_BASE =
  "https://raw.githubusercontent.com/Ian9Franco/companion_gest/main";
const APP_URL = "https://companion-gest.vercel.app";

const EXCLUDED_DOC_DIRS = new Set(["env"]);
const EXCLUDED_DOC_FILES = new Set(["README.md"]);

const PRIORITY_DOCS = [
  "ARQUITECTURA-UI-Y-MODULOS.md",
  "FLAVORS-TEMAS-Y-ESCALABILIDAD.md",
  "ESTRATEGIA-STORAGE-DB-Y-LOCAL-INDEX.md",
  "CONTRATO-PRODUCTO-INTELIGENCIA-Y-OPERACIONES.md",
  "CHAT-INTEGRADO.md",
  "CLIENT-ACCESS.md",
  "SIGNUP-APPROVAL.md",
  "meta-ads-onboarding.md",
  "meta-ads-compliance-and-tokens.md",
  "tiendanube-integration.md",
  "drive.md",
  "DRIVE-GO-LIVE.md",
  "FLAVOR-POR-CUENTA-LOGIN-NEUTRO.md",
  "IA-ROADMAP-ETAPAS-2-Y-3.md",
  "ASIGNACION-TAREAS.md",
  "TOMAR-TAREA.md",
  "ESTILO-ARTISTICO-Y-SISTEMA-VISUAL.md",
  "SISTEMA-DE-ANIMACIONES-Y-MICROINTERACCIONES.md",
  "SUPABASE-MIGRATIONS-STATUS.md",
];

function readText(filePath) {
  return fs.readFileSync(filePath, "utf8").replace(/\r\n/g, "\n").trim();
}

function getVersion() {
  const pkgPath = path.join(ROOT, "frontend", "package.json");
  const pkg = JSON.parse(readText(pkgPath));
  return pkg.version ?? "0.0.0";
}

function extractTitleAndSummary(markdown, fallbackName) {
  const lines = markdown.split("\n");
  let title = fallbackName.replace(/\.md$/i, "");
  let summary = "";

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("# ")) {
      title = line.slice(2).trim();
      continue;
    }
    if (
      line.startsWith("#") ||
      line.startsWith("---") ||
      line.startsWith("```") ||
      line.startsWith("|") ||
      line.startsWith("<")
    ) {
      continue;
    }
    summary = line
      .replace(/^>\s*/, "")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[*_`]/g, "")
      .trim();
    if (summary.length > 180) {
      summary = `${summary.slice(0, 177).trimEnd()}...`;
    }
    break;
  }

  return { title, summary };
}

function collectSafeDocs() {
  const docsDir = path.join(ROOT, "docs");
  const entries = fs.readdirSync(docsDir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (EXCLUDED_DOC_DIRS.has(entry.name.toLowerCase())) continue;
      continue;
    }
    if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
    if (EXCLUDED_DOC_FILES.has(entry.name)) continue;

    const absPath = path.join(docsDir, entry.name);
    const relPath = `docs/${entry.name}`;
    const content = readText(absPath);
    const { title, summary } = extractTitleAndSummary(content, entry.name);

    files.push({ name: entry.name, relPath, title, summary, content });
  }

  const priorityIndex = new Map(PRIORITY_DOCS.map((name, i) => [name, i]));
  files.sort((a, b) => {
    const pa = priorityIndex.has(a.name) ? priorityIndex.get(a.name) : 999;
    const pb = priorityIndex.has(b.name) ? priorityIndex.get(b.name) : 999;
    if (pa !== pb) return pa - pb;
    return a.name.localeCompare(b.name, "es");
  });

  return files;
}

function renderTvaSection(tva) {
  const { TVA_DOMAINS, TVA_NODES, TVA_EDGES, TVA_SIMULATIONS } = tva;
  const nodeById = new Map(TVA_NODES.map((n) => [n.id, n]));
  const domainLabel = new Map(TVA_DOMAINS.map((d) => [d.id, d.label]));

  const lines = [];
  lines.push("# Arquitectura Técnica y Mapa TVA (Timeline de Arquitectura)");
  lines.push("");
  lines.push(
    "Fuente canónica: `frontend/lib/tva/tvaPipelineData.ts` (en la app vive en `/tva`, protegida por sesión)."
  );
  lines.push("");
  lines.push(
    `Resumen: **${TVA_NODES.length} nodos**, **${TVA_EDGES.length} conexiones**, **${TVA_DOMAINS.length - 1} dominios** y **${TVA_SIMULATIONS.length} simulaciones end-to-end**.`
  );
  lines.push("");

  const zones = [
    {
      id: "trunk",
      title: "Tronco central — Sagrada Línea del Tiempo (flujo obligatorio)",
    },
    {
      id: "upper",
      title: "Ramas superiores — Auto-Cron, Meta Ads, IG, Competencia y Tiendanube",
    },
    {
      id: "lower",
      title: "Ramas inferiores — Modo Manual, Criptografía, Drive, Pinterest, Push y DB",
    },
  ];

  for (const zone of zones) {
    const nodes = TVA_NODES.filter((n) => n.zone === zone.id);
    if (!nodes.length) continue;
    lines.push(`## ${zone.title}`);
    lines.push("");
    for (const node of nodes) {
      const meta = [
        `\`${node.code}\``,
        domainLabel.get(node.domain) ?? node.domain,
        node.badge ? `Badge: ${node.badge}` : null,
        node.schedule ? `Horario: ${node.schedule}` : null,
      ]
        .filter(Boolean)
        .join(" · ");
      lines.push(`### ${node.label} (${meta})`);
      lines.push("");
      lines.push(node.summary);
      if (node.items?.length) {
        lines.push("");
        for (const item of node.items) {
          lines.push(`- ${item}`);
        }
      }
      lines.push("");
    }
  }

  lines.push("## Conexiones principales del grafo TVA");
  lines.push("");
  for (const edge of TVA_EDGES) {
    const from = nodeById.get(edge.from);
    const to = nodeById.get(edge.to);
    const fromLabel = from ? `${from.code} (${from.shortLabel})` : edge.from;
    const toLabel = to ? `${to.code} (${to.shortLabel})` : edge.to;
    const kind = edge.trunk ? " [TRONCO]" : edge.nexus ? " [NEXUS]" : "";
    const label = edge.label ? ` — ${edge.label}` : "";
    lines.push(`- ${fromLabel} → ${toLabel}${kind}${label}`);
  }
  lines.push("");

  lines.push("## Simulaciones end-to-end (flujos trazados)");
  lines.push("");
  for (const sim of TVA_SIMULATIONS) {
    lines.push(`### ${sim.label} (\`${sim.id}\`)`);
    lines.push("");
    lines.push(sim.description);
    lines.push("");
    sim.steps.forEach((step, idx) => {
      const node = nodeById.get(step.nodeId);
      const code = node ? `${node.code} · ${node.shortLabel}` : step.nodeId;
      lines.push(`${idx + 1}. **${code}**: ${step.action}`);
    });
    lines.push("");
  }

  return lines.join("\n").trim();
}

function buildLlmsIndex({ version, docs, tva }) {
  const generated = new Date().toISOString().slice(0, 10);
  const lines = [];
  lines.push("# Companion Gest");
  lines.push("");
  lines.push(
    "> Plataforma web y PWA de gestión operativa multi-flavor (marca blanca) para agencias de marketing, diseño y desarrollo web. Construida con Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, Framer Motion y Supabase (Auth, PostgreSQL con RLS, Realtime, Storage y Edge Functions)."
  );
  lines.push("");
  lines.push(`- Versión de \`frontend/package.json\`: \`v${version}\``);
  lines.push(`- Demo en vivo: ${APP_URL}/`);
  lines.push(`- Repositorio: https://github.com/Ian9Franco/companion_gest`);
  lines.push(`- Actualizado: ${generated}`);
  lines.push("");
  lines.push("## Contexto completo en un solo archivo");
  lines.push("");
  lines.push(
    `- [llms-full.txt (GitHub raw)](${REPO_RAW_BASE}/llms-full.txt): README + mapa técnico completo de TVA (${tva.TVA_NODES.length} nodos, ${tva.TVA_EDGES.length} conexiones, ${tva.TVA_SIMULATIONS.length} simulaciones) + ${docs.length} documentos técnicos de \`docs/\` en un único archivo.`
  );
  lines.push(
    `- [llms-full.txt (Vercel)](${APP_URL}/llms-full.txt): misma versión servida desde el despliegue.`
  );
  lines.push("");
  lines.push("## Qué incluye la arquitectura TVA");
  lines.push("");
  lines.push(
    `- **Tronco obligatorio:** App UI → Auth & RLS Guard → Tenant Router (\`active_flavor_id\`) → Sync Policy / Locks / Circuit Breaker → Cifrado AES-256-GCM → Supabase PostgreSQL (66 tablas con RLS).`
  );
  lines.push(
    `- **Ramas superiores:** Realtime & cola optimista, política automática (System User Token + cron diario 13:00 ART), Meta Ads & Alertas/Recommendations, Instagram orgánico & competencia (3rd-party), Tiendanube OAuth & ROAS web.`
  );
  lines.push(
    `- **Ramas inferiores:** política manual (User Token), bóvedas criptográficas Meta/Pinterest, Google Drive API v3, Pinterest API v5, Resend, Web Push VAPID y tablas de clientes/equipo/cloud.`
  );
  lines.push(
    `- Fuente técnica en texto plano: [frontend/lib/tva/tvaPipelineData.ts](${REPO_RAW_BASE}/frontend/lib/tva/tvaPipelineData.ts)`
  );
  lines.push("");
  lines.push("## Documentación técnica (`docs/`)");
  lines.push("");
  for (const doc of docs) {
    const desc = doc.summary ? `: ${doc.summary}` : "";
    lines.push(`- [${doc.title}](${REPO_RAW_BASE}/${doc.relPath})${desc}`);
  }
  lines.push("");
  lines.push("## Nota de exclusión");
  lines.push("");
  lines.push(
    "Este índice excluye `docs/env/` y archivos de entorno/credenciales ignorados por `.gitignore`."
  );
  lines.push("");

  return lines.join("\n");
}

function buildLlmsFull({ version, readme, docs, tvaSection }) {
  const generated = new Date().toISOString().slice(0, 10);
  const parts = [
    `# Companion Gest — Contexto Técnico Completo para LLMs`,
    ``,
    `- Versión (\`frontend/package.json\`): \`v${version}\``,
    `- Repositorio: https://github.com/Ian9Franco/companion_gest`,
    `- Demo en vivo: ${APP_URL}/`,
    `- Generado automáticamente: ${generated} por \`scripts/generate-llms-txt.mjs\``,
    `- Documentos incluidos: README.md + grafo TVA (\`frontend/lib/tva/tvaPipelineData.ts\`) + ${docs.length} archivos de \`docs/\` (excluyendo \`docs/env/\`).`,
    ``,
    `---`,
    ``,
    `<!-- SOURCE: README.md -->`,
    readme,
    ``,
    `---`,
    ``,
    `<!-- SOURCE: frontend/lib/tva/tvaPipelineData.ts -->`,
    tvaSection,
  ];

  for (const doc of docs) {
    parts.push(
      ``,
      `---`,
      ``,
      `<!-- SOURCE: ${doc.relPath} -->`,
      doc.content
    );
  }

  parts.push(``);
  return parts.join("\n");
}

function writeOutput(relPath, content) {
  const absPath = path.join(ROOT, relPath);
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  fs.writeFileSync(absPath, content, "utf8");
  const kb = (Buffer.byteLength(content, "utf8") / 1024).toFixed(1);
  console.log(`Generated ${relPath} (${kb} KB)`);
}

async function main() {
  const tvaPath = path.join(
    ROOT,
    "frontend",
    "lib",
    "tva",
    "tvaPipelineData.ts"
  );
  const tva = await import(pathToFileURL(tvaPath).href);
  const version = getVersion();
  const readme = readText(path.join(ROOT, "README.md"));
  const docs = collectSafeDocs();
  const tvaSection = renderTvaSection(tva);

  const llmsTxt = buildLlmsIndex({ version, docs, tva });
  const llmsFullTxt = buildLlmsFull({ version, readme, docs, tvaSection });

  writeOutput("llms.txt", llmsTxt);
  writeOutput("llms-full.txt", llmsFullTxt);
  writeOutput("frontend/public/llms.txt", llmsTxt);
  writeOutput("frontend/public/llms-full.txt", llmsFullTxt);

  console.log(
    `Done: ${docs.length} docs, ${tva.TVA_NODES.length} TVA nodes, ${tva.TVA_SIMULATIONS.length} simulations.`
  );
}

main().catch((err) => {
  console.error("Failed to generate llms.txt files:", err);
  process.exit(1);
});
