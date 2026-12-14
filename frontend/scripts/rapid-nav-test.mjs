import { chromium, devices } from "playwright";

const BASE = process.env.BASE_URL || "http://127.0.0.1:3001";
const RUNS = Number(process.env.RUNS || 3);

const ROUTES = [
  { href: "/clients", heading: /Clientes/i },
  { href: "/tasks", heading: /Tareas/i },
  { href: "/resources", heading: /Recursos/i },
  { href: "/team", heading: /Equipo|General|chat/i },
  { href: "/commissions", heading: /Comisiones/i },
  { href: "/", heading: /Buenos días|Buenas tardes|Buenas noches|En qué vas/i },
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
  await page.waitForTimeout(800);

  const navRoot =
    mode === "mobile"
      ? page.locator(".mobile-bottom-nav")
      : page.locator("aside").first();

  for (const { href, heading } of ROUTES) {
    let link = navRoot.locator(`a[href="${href}"]`).first();
    if ((await link.count()) === 0 && href !== "/commissions") {
      link = page.locator(`a[href="${href}"]`).first();
    }
    if ((await link.count()) === 0) {
      console.warn(`skip ${href} — link not in ${mode} chrome`);
      continue;
    }
    if (mode === "mobile") await link.tap({ force: true });
    else await link.click({ force: true });
    await page.waitForTimeout(600);

    const urlPath = new URL(page.url()).pathname;
    const urlOk = href === "/" ? urlPath === "/" : urlPath.startsWith(href);
    const matched = await waitForRoute(page, href, 1000);

    if (!urlOk || matched !== true) {
      failures.push({
        href,
        urlPath,
        urlOk,
        routeOk: matched === true,
        marker: matched !== true ? matched.marker : undefined,
      });
    }
  }
  return failures;
}

async function runOnce(browser, mode, idx) {
  const context =
    mode === "mobile"
      ? await browser.newContext({ ...devices["iPhone 13"] })
      : await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const failures = await rapidNav(page, mode);
  await context.close();
  return { mode, idx, failures };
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
    console.log(`PASS ${result.mode} run ${result.idx}`);
  } else {
    failed = true;
    console.log(`FAIL ${result.mode} run ${result.idx}:`, JSON.stringify(result.failures, null, 2));
  }
}
process.exit(failed ? 1 : 0);