#!/usr/bin/env node
"use strict";

const { execFileSync, spawnSync } = require("child_process");
const readline = require("readline");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function ask(question) {
  return new Promise((resolve) => rl.question(question, (ans) => resolve(ans.trim())));
}

function git(args, options = {}) {
  return execFileSync("git", args, {
    encoding: "utf8",
    stdio: options.inherit ? "inherit" : "pipe",
  });
}

function runInteractive(cmd, args) {
  const res = spawnSync(cmd, args, { stdio: "inherit", shell: process.platform === "win32" });
  return res.status === 0;
}

function hasGhCli() {
  const res = spawnSync("gh", ["--version"], { stdio: "ignore", shell: process.platform === "win32" });
  return res.status === 0;
}

function slugify(text) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "cambios";
}

async function main() {
  console.log("\n=== Asistente de Commit / Push / PR ===\n");

  const status = git(["status", "--short"]).trim();
  if (!status) {
    console.log("No hay cambios para commitear.");
    rl.close();
    return;
  }

  const currentBranch = git(["rev-parse", "--abbrev-ref", "HEAD"]).trim();
  console.log(`Rama actual: ${currentBranch}`);
  console.log("\nCambios detectados:");
  console.log(status);
  console.log("");

  const stageAns = (await ask("¿Hacer 'git add -A' para incluir todos los cambios? (S/n): ")).toLowerCase();
  if (stageAns === "n" || stageAns === "no") {
    const staged = git(["diff", "--cached", "--name-only"]).trim();
    if (!staged) {
      console.log("No hay archivos en stage. Operación cancelada.");
      rl.close();
      return;
    }
    console.log("\nSe commitearán solo los archivos ya en stage.");
  } else {
    git(["add", "-A"], { inherit: true });
  }

  const commitMsg = await ask("Mensaje de commit: ");
  if (!commitMsg) {
    console.log("El mensaje de commit no puede estar vacío. Operación cancelada.");
    rl.close();
    return;
  }

  git(["commit", "-m", commitMsg], { inherit: true });
  console.log("\nCommit creado.\n");

  console.log("¿Qué querés hacer ahora?");
  console.log("  1) Pushear directo a main");
  console.log("  2) Crear/usar rama y abrir PR apuntando a main");
  console.log("  3) Solo dejar el commit local (salir)");

  const choice = await ask("\nElegí una opción (1/2/3): ");

  if (choice === "1") {
    if (currentBranch !== "main") {
      const confirm = (
        await ask(`Estás en '${currentBranch}', no en 'main'. ¿Pushear '${currentBranch}' a origin/main? (s/N): `)
      ).toLowerCase();
      if (confirm !== "s" && confirm !== "si" && confirm !== "y") {
        console.log("Push cancelado.");
        rl.close();
        return;
      }
      git(["push", "origin", `${currentBranch}:main`], { inherit: true });
    } else {
      git(["push", "origin", "main"], { inherit: true });
    }
    console.log("\nPush completado.");
  } else if (choice === "2") {
    let targetBranch = currentBranch;
    if (currentBranch === "main") {
      const defaultBranch = `feat/${slugify(commitMsg)}`;
      const branchInput = await ask(`Nombre de la nueva rama [${defaultBranch}]: `);
      targetBranch = branchInput || defaultBranch;
      git(["checkout", "-b", targetBranch], { inherit: true });
    }

    git(["push", "-u", "origin", targetBranch], { inherit: true });

    if (!hasGhCli()) {
      console.log(
        `\nRama '${targetBranch}' pusheada. No se detectó GitHub CLI ('gh'); abrí el PR manualmente apuntando a 'main'.`,
      );
      rl.close();
      return;
    }

    const prTitle = (await ask(`Título del PR [${commitMsg}]: `)) || commitMsg;
    const prBody = await ask("Descripción del PR (opcional, Enter para omitir): ");

    const prArgs = ["pr", "create", "--base", "main", "--head", targetBranch, "--title", prTitle];
    if (prBody) {
      prArgs.push("--body", prBody);
    } else {
      prArgs.push("--body", "");
    }

    const ok = runInteractive("gh", prArgs);
    if (!ok) {
      console.log("\nNo se pudo abrir el PR automáticamente con 'gh'.");
    }
  } else {
    console.log("\nListo. El commit quedó solo en local.");
  }

  rl.close();
}

main().catch((err) => {
  console.error("\nError:", err.message || err);
  rl.close();
  process.exit(1);
});
