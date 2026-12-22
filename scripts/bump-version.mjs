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

console.log(`Bumped frontend version to ${nextVersion}`);
