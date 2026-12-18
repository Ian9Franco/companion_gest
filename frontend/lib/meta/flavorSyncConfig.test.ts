import { afterEach, describe, expect, it, vi } from "vitest";
import {
  parseDisabledFlavors,
  resolveFlavorSyncSwitches,
} from "@/lib/meta/flavorSyncConfig";

afterEach(() => vi.unstubAllEnvs());

describe("parseDisabledFlavors", () => {
  it("parses comma separated flavors, trimming and lowercasing", () => {
    expect([...parseDisabledFlavors(" Fanger , PALO-ALTO ,, ")]).toEqual([
      "fanger",
      "palo-alto",
    ]);
  });

  it("returns an empty set for empty values", () => {
    expect(parseDisabledFlavors(undefined).size).toBe(0);
    expect(parseDisabledFlavors(null).size).toBe(0);
    expect(parseDisabledFlavors("").size).toBe(0);
  });
});

describe("resolveFlavorSyncSwitches", () => {
  it("defaults to enabled when there is no row yet", () => {
    vi.stubEnv("META_SYNC_DISABLED_FLAVORS", "");
    expect(resolveFlavorSyncSwitches("fanger", null)).toEqual({
      autoSyncEnabled: true,
      manualSyncEnabled: true,
      disabledByEnv: false,
      pausedReason: null,
    });
  });

  it("honors DB flags per flavor (fanger: auto only)", () => {
    vi.stubEnv("META_SYNC_DISABLED_FLAVORS", "");
    expect(
      resolveFlavorSyncSwitches("fanger", {
        auto_sync_enabled: true,
        manual_sync_enabled: false,
        paused_reason: "  Solo cron diario  ",
      }),
    ).toEqual({
      autoSyncEnabled: true,
      manualSyncEnabled: false,
      disabledByEnv: false,
      pausedReason: "Solo cron diario",
    });
    expect(
      resolveFlavorSyncSwitches("palo-alto", {
        auto_sync_enabled: true,
        manual_sync_enabled: true,
        paused_reason: null,
      }),
    ).toEqual({
      autoSyncEnabled: true,
      manualSyncEnabled: true,
      disabledByEnv: false,
      pausedReason: null,
    });
  });

  it("kills both flows from the env var even when DB flags are enabled", () => {
    vi.stubEnv("META_SYNC_DISABLED_FLAVORS", " Fanger , palo-alto ");
    expect(
      resolveFlavorSyncSwitches("fanger", {
        auto_sync_enabled: true,
        manual_sync_enabled: true,
      }),
    ).toEqual({
      autoSyncEnabled: false,
      manualSyncEnabled: false,
      disabledByEnv: true,
      pausedReason: null,
    });
  });

  it("does not affect flavors missing from the env list", () => {
    vi.stubEnv("META_SYNC_DISABLED_FLAVORS", "fanger");
    expect(
      resolveFlavorSyncSwitches("palo-alto", {
        auto_sync_enabled: true,
        manual_sync_enabled: true,
      }),
    ).toEqual({
      autoSyncEnabled: true,
      manualSyncEnabled: true,
      disabledByEnv: false,
      pausedReason: null,
    });
  });
});
