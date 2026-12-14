import { chromium, devices } from "playwright";

const BASE = process.env.BASE_URL || "http://127.0.0.1:3001";
const RUNS = Number(process.env.RUNS || 3);
const CYCLES = Number(process.env.CYCLES || 3);
const TAP_MS = Number(process.env.TAP_MS || 600);

/** Clientes → Tareas → Recursos → Equipo → Comisiones → Inicio (user mobile torture path) */
const CYCLE_ROUTES = [
  "/clients",
  "/tasks",
  "/resources",
  "/team",
  "/commissions",
  "/",
];

async function waitForRoute(page, href, timeoutMs = 2500) {
  try {
    await page.waitForFunction(
      (targetHref) => {
        const path = window.location.pathname;
        const el = document.querySelector("#route-slot .route-root");
        if (!el) return false;
        const marker = el.getAttribute("data-route") || "";
        if (targetHref === "/") return path === "/" && marker === "/";
        return path.startsWith(targetHref) && marker === targetHref;
      },
      href,
      { timeout: timeoutMs }
    );
    return true;
  } catch {
    const path = await page.evaluate(() => window.location.pathname);
    const marker = await page
      .locator("#route-slot .route-root")
      .first()
      .getAttribute("data-route")
      .catch(() => null);
    return { ok: false, path, marker };
  }
}

async function rapidNav(page, mode) {
  const failures = [];
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 30000 });
  await waitForRoute(page, "/", 5000);

  const navRoot =
    mode === "mobile"
      ? page.locator(".mobile-bottom-nav")
      : page.locator("aside").first();

  for (let cycle = 0; cycle < CYCLES; cycle++) {
    for (const href of CYCLE_ROUTES) {
      let link = navRoot.locator(`a[href="${href}"]`).first();
      if ((await link.count()) === 0) {
        link = page.locator(`a[href="${href}"]`).first();
      }
      if ((await link.count()) === 0) {
        failures.push({ cycle: cycle + 1, href, error: "link missing" });
        continue;
      }

      const beforePath = await page.evaluate(() => window.location.pathname);

      if (mode === "mobile") await link.tap();
      else await link.click();

      await page.waitForTimeout(TAP_MS);

      const urlPath = new URL(page.url()).pathname;
      const urlOk = href === "/" ? urlPath === "/" : urlPath.startsWith(href);
      const matched = await waitForRoute(page, href, 2500);

      if (!urlOk || matched !== true) {
        failures.push({
          cycle: cycle + 1,
          href,
          beforePath,
          urlPath,
          urlOk,
          routeOk: matched === true,
          marker: matched !== true ? matched.marker : undefined,
        });
      }
    }
  }
  return failures;
}

async function runOnce(browser, mode, idx) {
  const phone = devices["iPhone 16 Pro"] ?? devices["iPhone 13"];
  const context =
    mode === "mobile"
      ? await browser.newContext({ ...phone, hasTouch: true })
      : await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const failures = await rapidNav(page, mode);
  await context.close();
  return { mode, idx, cycles: CYCLES, failures };
}

const browser = await chromium.launch({ headless: true });
const all = [];
for (let r = 0; r < RUNS; r++) {
  for (const mode of ["desktop", "mobile"]) {
    all.push(await runOnce(browser, mode, r + 1));
  }
}
await browser.close();

let failed = false;
for (const result of all) {
  if (result.failures.length === 0) {
    console.log(
      `PASS ${result.mode} run ${result.idx} (${result.cycles} cycles × ${CYCLE_ROUTES.length} taps)`
    );
  } else {
    failed = true;
    console.log(
      `FAIL ${result.mode} run ${result.idx}:`,
      JSON.stringify(result.failures, null, 2)
    );
  }
}
process.exit(failed ? 1 : 0);