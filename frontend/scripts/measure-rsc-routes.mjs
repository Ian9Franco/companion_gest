/**
 * Measure soft-navigation RSC flight time (preview or local).
 * Usage: BASE_URL=https://... node scripts/measure-rsc-routes.mjs
 */
const BASE = process.env.BASE_URL?.replace(/\/$/, "") || "http://127.0.0.1:3001";
const ROUTES = ["/", "/clients", "/tasks", "/team", "/resources", "/commissions"];

async function timeRsc(path) {
  const url = `${BASE}${path}`;
  const start = performance.now();
  const res = await fetch(url, {
    headers: {
      RSC: "1",
      "Next-Router-State-Tree": encodeURIComponent(JSON.stringify(["", { children: ["(dashboard)", { children: [path === "/" ? "page" : path.slice(1).replace(/\//g, ""), {}] }] }])),
    },
  });
  const ms = Math.round(performance.now() - start);
  return { path, status: res.status, ms, bytes: Number(res.headers.get("content-length") || 0) };
}

for (const path of ROUTES) {
  try {
    const r = await timeRsc(path);
    console.log(`${r.path}\t${r.status}\t${r.ms}ms`);
  } catch (e) {
    console.log(`${path}\tERR\t${e.message}`);
  }
}