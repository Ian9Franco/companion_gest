import { describe, expect, it } from "vitest";
import { classifyActiveApiRequest } from "./apiActivityTracker";

const url = (path: string) => new URL(`http://localhost${path}`);

describe("classifyActiveApiRequest", () => {
  it("ignores passive GET reads without refresh flags", () => {
    expect(classifyActiveApiRequest(url("/api/meta/ad-accounts"), "GET")).toBeNull();
    expect(classifyActiveApiRequest(url("/api/drive"), "GET")).toBeNull();
  });

  it("classifies Meta sync and credentials with Auth chain", () => {
    expect(classifyActiveApiRequest(url("/api/meta/sync"), "POST")).toEqual({
      node: "meta",
      label: "Sincronizando métricas Meta Ads",
      needsAuth: true,
      authLabel: "Sesión y permisos Meta",
    });
    expect(classifyActiveApiRequest(url("/api/meta/credentials/test"), "POST")).toMatchObject({
      node: "meta",
      label: "Validando token con Graph API",
      needsAuth: true,
    });
  });

  it("classifies Auth login mutations", () => {
    expect(classifyActiveApiRequest(url("/api/auth/login"), "POST")).toMatchObject({
      node: "auth",
      label: "Iniciando sesión en Companion",
      needsAuth: true,
    });
  });

  it("classifies Tiendanube, Drive, Pinterest, and Resend signup emails specifically", () => {
    expect(
      classifyActiveApiRequest(url("/api/clients/123/tiendanube/metrics?refresh=1"), "GET"),
    ).toMatchObject({
      node: "web",
      label: "Refrescando métricas Tiendanube",
      needsAuth: true,
    });
    expect(classifyActiveApiRequest(url("/api/drive"), "POST")).toMatchObject({
      node: "sync",
      label: "Subiendo o creando en Drive",
      needsAuth: true,
    });
    expect(classifyActiveApiRequest(url("/api/pinterest/sync"), "POST")).toMatchObject({
      node: "sync",
      label: "Sincronizando tableros Pinterest",
      needsAuth: true,
    });
    expect(classifyActiveApiRequest(url("/api/signup-approval/notify"), "POST")).toMatchObject({
      node: "sync",
      label: "Enviando correo vía Resend",
      needsAuth: true,
    });
  });

  it("skips Auth chain for public/local endpoints", () => {
    expect(classifyActiveApiRequest(url("/api/giphy?refresh=1"), "GET")).toMatchObject({
      node: "sync",
      label: "Buscando GIFs en Giphy",
      needsAuth: false,
    });
    expect(classifyActiveApiRequest(url("/api/weather/buenos-aires?refresh=1"), "GET")).toMatchObject({
      node: "sync",
      label: "Actualizando clima Buenos Aires",
      needsAuth: false,
    });
  });
});
