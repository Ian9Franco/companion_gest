import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const pkgPath = path.join(rootDir, "frontend", "package.json");
const lockPath = path.join(rootDir, "frontend", "package-lock.json");

const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
const parts = String(pkg.version || "0.0.0").split(".").map((n) => Number(n) || 0);
let [major, minor, patch] = parts;
if (patch >= 99) {
  minor += 1;
  patch = 0;
} else {
  patch += 1;
}
const nextVersion = `${major}.${minor}.${patch}`;
pkg.version = nextVersion;
fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");

if (fs.existsSync(lockPath)) {
  const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
  lock.version = nextVersion;
  if (lock.packages && lock.packages[""]) {
    lock.packages[""].version = nextVersion;
  }
  fs.writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`, "utf8");
}

function countSqlMigrations() {
  const migrationsDir = path.join(rootDir, "supabase", "migrations");
  if (!fs.existsSync(migrationsDir)) return null;
  return fs
    .readdirSync(migrationsDir)
    .filter((name) => name.toLowerCase().endsWith(".sql")).length;
}

function replaceVersionInFile(relPath, replacer) {
  const absPath = path.join(rootDir, relPath);
  if (!fs.existsSync(absPath)) return;
  const before = fs.readFileSync(absPath, "utf8");
  const after = replacer(before);
  if (after !== before) {
    fs.writeFileSync(absPath, after, "utf8");
  }
}

const migrationCount = countSqlMigrations();

const syncReadme = (text) => {
  let out = text.replace(
    /(- \*\*Versión:\*\* `)v\d+\.\d+\.\d+(`)/,
    `$1v${nextVersion}$2`,
  );
  if (migrationCount !== null) {
    out = out.replace(
      /\*\*\d+ migraciones SQL\*\*/,
      `**${migrationCount} migraciones SQL**`,
    );
  }
  return out;
};

const syncLlms = (text) => {
  let out = text
    .replace(
      /(- Versión(?: de)? \(`frontend\/package\.json`\): `)v\d+\.\d+\.\d+(`)/g,
      `$1v${nextVersion}$2`,
    )
    .replace(
      /(- Versión de `frontend\/package\.json`: `)v\d+\.\d+\.\d+(`)/g,
      `$1v${nextVersion}$2`,
    );
  return syncReadme(out);
};

replaceVersionInFile("README.md", syncReadme);
for (const rel of [
  "llms.txt",
  "llms-full.txt",
  "frontend/public/llms.txt",
  "frontend/public/llms-full.txt",
]) {
  replaceVersionInFile(rel, syncLlms);
}

console.log(
  `Bumped frontend version to ${nextVersion}${migrationCount !== null ? ` (${migrationCount} SQL migrations)` : ""} and synced README/llms files`,
);
