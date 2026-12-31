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

/** @typedef {{ name: string; path: string; kind: "dir" | "file"; ext?: string; fileCount?: number; children?: TreeNode[] }} TreeNode */

/** @type {TreeNode} */
const root = { name: "companion_gest", path: "", kind: "dir", fileCount: 0, children: [] };

function ensureDir(parent, name, fullPath) {
  let child = parent.children.find((c) => c.kind === "dir" && c.name === name);
  if (!child) {
    child = { name, path: fullPath, kind: "dir", fileCount: 0, children: [] };
    parent.children.push(child);
  }
  return child;
}

for (const file of files) {
  const parts = file.split("/");
  let curr = root;
  curr.fileCount += 1;
  let acc = "";
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    acc = acc ? `${acc}/${part}` : part;
    if (i === parts.length - 1) {
      const dot = part.lastIndexOf(".");
      const ext = dot > 0 ? part.slice(dot + 1).toLowerCase() : "";
      curr.children.push({ name: part, path: acc, kind: "file", ext });
    } else {
      curr = ensureDir(curr, part, acc);
      curr.fileCount += 1;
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
  sqlMigrations: files.filter((f) => f.startsWith("supabase/migrations/") && f.endsWith(".sql")).length,
  frontendFiles: files.filter((f) => f.startsWith("frontend/")).length,
  docsFiles: files.filter((f) => f.startsWith("docs/")).length,
  apiRoutes: files.filter((f) => f.includes("/app/api/") && f.endsWith("route.ts")).length,
};

const outPath = path.resolve("frontend/lib/tva/tvaFileTreeData.ts");
const banner = `/**
 * Manifiesto estructural SOLO METADATA del repositorio (SIN código fuente ni secretos).
 * Generado con \`node scripts/generate-tva-tree.mjs\`.
 */

export interface TvaTreeNode {
  name: string;
  path: string;
  kind: "dir" | "file";
  ext?: string;
  fileCount?: number;
  children?: TvaTreeNode[];
}

export const TVA_ARCHIVE_STATS = ${JSON.stringify(stats, null, 2)} as const;

export const TVA_ARCHIVE_TREE: TvaTreeNode = ${JSON.stringify(root)};
`;

fs.writeFileSync(outPath, banner, "utf8");
console.log(`Generated ${outPath}: ${stats.totalFiles} files, ${stats.sqlMigrations} SQL migrations, ${stats.apiRoutes} API routes.`);
