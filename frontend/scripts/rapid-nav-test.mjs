import { chromium, devices } from "playwright";

const BASE = process.env.BASE_URL || "http://127.0.0.1:3001";
const RUNS = Number(process.env.RUNS || 3);
const CYCLES = Number(process.env.CYCLES || 3);
const TAP_MS = Number(process.env.TAP_MS || 600);
const RTT_MS = Number(process.env.RTT_MS || 150);

const CYCLE_ROUTES = [
  { href: "/clients", pattern: /Clientes/i },
  { href: "/tasks", pattern: /Tareas/i },
  { href: "/resources", pattern: /Recursos/i },
  { href: "/team", pattern: /Equipo|General del equipo/i },
  { href: "/commissions", pattern: /Comisiones/i },
  { href: "/", pattern: /Buenos días|Buenas tardes|Buenas noches|En qué vas/i },
];

function seedReturningUser(page, flavorId = "palo-alto") {
  return page.addInitScript((fid) => {
    const lastView = {
      planner: { clientId: "", mode: "agenda", year: 2026, month: 0, day: 14 },
      clients: { listMode: "active", activeClientId: null },
      team: { channelId: "general" },
      tasks: { unreadFirst: false },
    };
    localStorage.setItem(`companion_last_view_v1_${fid}`, JSON.stringify(lastView));
    localStorage.setItem("companion_cached_flavor_v1", fid);
    const workspace = {
      members: [
        {
          id: "m1",
          name: "Tester",
          icon: "star",
          color: "#2563eb",
          role: "admin",
        },
      ],
      currentUserId: "m1",
      clients: [
        {
          id: "c1",
          name: "Cliente Demo",
          industry: "General",
          industryCategory: "Otros",
          dossier: { services: [], contacts: [], locations: [] },
          memberIds: ["m1"],
          palette: "stone",
        },
      ],
      tasks: [],
      resources: [],
      messages: [],
      chatChannels: [{ id: "general", name: "General", type: "team" }],
    };
    localStorage.setItem(`companion_gest_state_v3_${fid}`, JSON.stringify(workspace));
  }, flavorId);
}

async function applyLatency(page) {
  if (RTT_MS <= 0) return;
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    downloadThroughput: (1.5 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
    latency: RTT_MS,
  });
}

async function waitForNav(page, href, pattern, timeoutMs = 6000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const path = new URL(page.url()).pathname;
    const pathOk = href === "/" ? path === "/" : path.startsWith(href);
    const text = await page.locator("main").innerText().catch(() => "");
    if (pathOk && pattern.test(text)) return true;
    await page.waitForTimeout(60);
  }
  return {
    ok: false,
    path: new URL(page.url()).pathname,
    preview: (await page.locator("main").innerText().catch(() => "")).slice(0, 100),
  };
}

async function rapidNav(page, mode) {
  const failures = [];
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await waitForNav(page, "/", CYCLE_ROUTES[5].pattern, 15000);

  const navRoot =
    mode === "mobile"
      ? page.locator(".mobile-bottom-nav")
      : page.locator("aside").first();

  for (let cycle = 0; cycle < CYCLES; cycle++) {
    for (const { href, pattern } of CYCLE_ROUTES) {
      let link = navRoot.locator(`a[href="${href}"]`).first();
      if ((await link.count()) === 0) link = page.locator(`a[href="${href}"]`).first();
      if ((await link.count()) === 0) {
        failures.push({ cycle: cycle + 1, href, error: "link missing" });
        continue;
      }

      const before = new URL(page.url()).pathname;
      if (mode === "mobile") await link.tap();
      else await link.click();

      await page.waitForTimeout(TAP_MS);

      const matched = await waitForNav(page, href, pattern, 3500);
      if (matched !== true) {
        failures.push({
          cycle: cycle + 1,
          href,
          before,
          ...matched,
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
  await seedReturningUser(page);
  await applyLatency(page);
  const failures = await rapidNav(page, mode);
  await context.close();
  return { mode, idx, cycles: CYCLES, rtt: RTT_MS, failures };
}

const browser = await chromium.launch({ headless: true });
const all = [];
const MODES = process.env.MODES ? process.env.MODES.split(",") : ["desktop", "mobile"];
for (let r = 0; r < RUNS; r++) {
  for (const mode of MODES) {
    all.push(await runOnce(browser, mode, r + 1));
  }
}
await browser.close();

let failed = false;
for (const result of all) {
  if (result.failures.length === 0) {
    console.log(
      `PASS ${result.mode} run ${result.idx} (${result.cycles} cycles, RTT ${result.rtt}ms)`
    );
  } else {
    failed = true;
    console.log(`FAIL ${result.mode} run ${result.idx}:`, JSON.stringify(result.failures, null, 2));
  }
}
process.exit(failed ? 1 : 0);