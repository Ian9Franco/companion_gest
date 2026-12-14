#!/usr/bin/env node
/**
 * Actualiza la versión semver de `frontend/package.json`.
 * Uso: node scripts/bump-version.mjs [patch|minor|major]
 */
import fs from "node:fs";
import path from "node:path";

const kind = process.argv[2] || "patch";
if (!["patch", "minor", "major"].includes(kind)) {
  console.error("Uso: node scripts/bump-version.mjs [patch|minor|major]");
  process.exit(1);
}

const pkgPath = path.resolve(process.cwd(), "frontend", "package.json");
const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
const [major, minor, patch] = String(pkg.version || "0.1.0")
  .split(".")
  .map((n) => Number.parseInt(n, 10) || 0);

const next =
  kind === "major"
    ? `${major + 1}.0.0`
    : kind === "minor"
    ? `${major}.${minor + 1}.0`
    : `${major}.${minor}.${patch + 1}`;

pkg.version = next;
fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");
console.log(`frontend/package.json actualizado: v${major}.${minor}.${patch} -> v${next}`);
