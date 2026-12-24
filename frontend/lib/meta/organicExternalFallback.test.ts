import { describe, expect, it } from "vitest";
import {
  buildExternalConfirmPayload,
  externalConfirmMessage,
  isExternalFallbackAllowed,
  organicUsesMetaGraph,
  readAllowExternalFallbackBody,
} from "@/lib/meta/organicExternalFallback";

describe("organicUsesMetaGraph", () => {
  it("excludes only the personal user-token flavor", () => {
    expect(organicUsesMetaGraph("fanger")).toBe(false);
    expect(organicUsesMetaGraph(" Fanger ")).toBe(false);
    expect(organicUsesMetaGraph("palo-alto")).toBe(true);
    expect(organicUsesMetaGraph("companion")).toBe(true);
    expect(organicUsesMetaGraph("")).toBe(true);
    expect(organicUsesMetaGraph(null)).toBe(true);
  });
});

describe("isExternalFallbackAllowed", () => {
  it("accepts booleans and 1/true strings only", () => {
    expect(isExternalFallbackAllowed(true)).toBe(true);
    expect(isExternalFallbackAllowed("1")).toBe(true);
    expect(isExternalFallbackAllowed(" TRUE ")).toBe(true);
    expect(isExternalFallbackAllowed(false)).toBe(false);
    expect(isExternalFallbackAllowed("0")).toBe(false);
    expect(isExternalFallbackAllowed(undefined)).toBe(false);
    expect(isExternalFallbackAllowed(null)).toBe(false);
    expect(isExternalFallbackAllowed("yes")).toBe(false);
  });
});

describe("readAllowExternalFallbackBody", () => {
  it("treats an empty body as false", async () => {
    expect(await readAllowExternalFallbackBody({ text: async () => "" })).toBe(false);
    expect(await readAllowExternalFallbackBody({ text: async () => "   " })).toBe(false);
  });

  it("treats invalid JSON as false", async () => {
    expect(await readAllowExternalFallbackBody({ text: async () => "{" })).toBe(false);
    expect(await readAllowExternalFallbackBody({ text: async () => "[]" })).toBe(false);
    expect(await readAllowExternalFallbackBody({ text: async () => "null" })).toBe(false);
  });

  it("reads the flag from a JSON object", async () => {
    expect(
      await readAllowExternalFallbackBody({
        text: async () => JSON.stringify({ allowExternalFallback: true }),
      }),
    ).toBe(true);
    expect(
      await readAllowExternalFallbackBody({
        text: async () => JSON.stringify({ allowExternalFallback: false }),
      }),
    ).toBe(false);
    expect(
      await readAllowExternalFallbackBody({ text: async () => JSON.stringify({}) }),
    ).toBe(false);
  });
});

describe("external confirmation copy", () => {
  it("explains the missing portfolio / non-commercial profile case in Spanish", () => {
    const message = externalConfirmMessage({
      provider: "apify",
      username: "@acme",
      reason: "not_in_business_portfolio",
    });
    expect(message).toContain("@acme");
    expect(message).toContain("Meta Business Portfolio");
    expect(message).toContain("no comercial");
    expect(message).toContain("Apify");
  });

  it("names InstaGapi for stories", () => {
    const message = externalConfirmMessage({
      provider: "instagapi",
      username: "acme",
      reason: "not_in_business_portfolio",
    });
    expect(message).toContain("InstaGapi");
    expect(message).toContain("historias");
  });

  it("explains the missing Meta token case in Spanish", () => {
    const message = externalConfirmMessage({
      provider: "apify",
      username: "@acme",
      reason: "no_meta_token",
    });
    expect(message).toContain("@acme");
    expect(message).toContain("token de Meta");
    expect(message).toContain("Apify");
  });

  it("builds a structured payload", () => {
    expect(
      buildExternalConfirmPayload({
        provider: "instagapi",
        username: "acme",
        reason: "meta_graph_unavailable",
      }),
    ).toMatchObject({
      ok: true,
      needsExternalConfirm: true,
      externalProvider: "instagapi",
      externalConfirmReason: "meta_graph_unavailable",
      username: "acme",
    });
  });
});
