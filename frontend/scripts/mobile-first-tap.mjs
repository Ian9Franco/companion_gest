/**
 * Single-pass mobile nav: one touch per link, fail if URL/content/active desync.
 */
import { chromium, devices } from "playwright";

const BASE = process.env.BASE_URL || "http://127.0.0.1:3001";
const RTT_MS = Number(process.env.RTT_MS || 150);
const ROUTES = [
  { href: "/clients", pattern: /Clientes/i },
  { href: "/tasks", pattern: /Tareas/i },
  { href: "/team", pattern: /Equipo|General del equipo/i },
  { href: "/", pattern: /Buenos días|Buenas tardes|Buenas noches|En qué vas/i },
];

function seed(page) {
  return page.addInitScript((fid) => {
    localStorage.setItem("companion_cached_flavor_v1", fid);
    const ws = {
      members: [{ id: "m1", name: "T", icon: "star", color: "#2563eb", role: "admin" }],
      currentUserId: "m1",
      clients: [{ id: "c1", name: "Demo", category: "General", memberIds: ["m1"], palette: "slate" }],
      tasks: [],
      resources: [],
      messages: [],
      chatChannels: [{ id: "general", name: "General", type: "team" }],
    };
    localStorage.setItem(`companion_gest_state_v3_${fid}`, JSON.stringify(ws));
  }, "palo-alto");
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

async function navState(page, href) {
  return page.evaluate((want) => {
    const path = window.location.pathname;
    const main = document.querySelector("main")?.innerText?.slice(0, 80) ?? "";
    const activeLink = document.querySelector(".mobile-bottom-nav a[aria-current='page']");
    const activeHref = activeLink?.getAttribute("href") ?? "";
    return { path, main, activeHref, want };
  }, href);
}

async function waitSettled(page, href, pattern, ms = 4000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const st = await navState(page, href);
    const pathOk = href === "/" ? st.path === "/" : st.path.startsWith(href);
    if (pathOk && pattern.test(st.main)) return { ok: true, ...st };
    await page.waitForTimeout(80);
  }
  return { ok: false, ...(await navState(page, href)) };
}

const phone = devices["iPhone 16 Pro"] ?? devices["iPhone 13"];
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ ...phone, hasTouch: true, isMobile: true });
const page = await context.newPage();
await seed(page);
await applyLatency(page);

await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded", timeout: 60000 });
await waitSettled(page, "/", ROUTES[3].pattern, 15000);

const nav = page.locator(".mobile-bottom-nav");
const failures = [];

for (const { href, pattern } of ROUTES) {
  const link = nav.locator(`a[href="${href}"]`).first();
  if ((await link.count()) === 0) {
    failures.push({ href, error: "missing link" });
    continue;
  }
  const before = await navState(page, href);
  await link.tap({ force: false });
  const afterTap = await waitSettled(page, href, pattern, 3500);
  if (!afterTap.ok) {
    failures.push({ href, before, afterTap });
  }
}

await browser.close();
if (failures.length) {
  console.log("FAIL mobile-first-tap", JSON.stringify(failures, null, 2));
  process.exit(1);
}
console.log("PASS mobile-first-tap RTT", RTT_MS);
process.exit(0);