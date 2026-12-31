import { describe, expect, it } from "vitest";
import {
  LIQUID_SPRING,
  MOTION_PROFILES,
  REDUCED_FADE,
  SQUISHY_SPRING,
  resolveSurfaceMotionProfile,
} from "./presets";

describe("lib/motion/presets surface motion profiles", () => {
  it("selects squishy profile when Liquid Glass is disabled", () => {
    const profile = resolveSurfaceMotionProfile({
      liquidGlass: false,
      reducedMotion: false,
    });
    expect(profile.mode).toBe("squishy");
    expect(profile.isLiquid).toBe(false);
    expect(profile.isReduced).toBe(false);
    expect(profile.spring).toEqual(SQUISHY_SPRING);
    expect(profile.spring).toEqual({
      type: "spring",
      stiffness: 520,
      damping: 32,
      mass: 0.9,
    });
    expect(profile.liquidBlurKeyframes).toBeNull();
    // Squash & stretch subtle (<= 3%)
    expect(Math.abs((profile.whileTap.scaleX ?? 1) - 1)).toBeLessThanOrEqual(0.0301);
    expect(Math.abs((profile.whileTap.scaleY ?? 1) - 1)).toBeLessThanOrEqual(0.0301);
  });

  it("selects liquid profile when Liquid Glass is enabled", () => {
    const profile = resolveSurfaceMotionProfile({
      liquidGlass: true,
      reducedMotion: false,
    });
    expect(profile.mode).toBe("liquid");
    expect(profile.isLiquid).toBe(true);
    expect(profile.isReduced).toBe(false);
    expect(profile.spring).toEqual(LIQUID_SPRING);
    expect(profile.spring).toEqual({
      type: "spring",
      stiffness: 260,
      damping: 26,
      mass: 1.1,
    });
    expect(profile.liquidBlurKeyframes).toEqual([18, 24, 18]);
  });

  it("forces 120ms fade without scales or springs when prefers-reduced-motion is active", () => {
    for (const liquidGlass of [false, true]) {
      const profile = resolveSurfaceMotionProfile({
        liquidGlass,
        reducedMotion: true,
      });
      expect(profile).toBe(MOTION_PROFILES.reduced);
      expect(profile.mode).toBe("reduced");
      expect(profile.isReduced).toBe(true);
      expect(profile.spring).toEqual(REDUCED_FADE);
      expect(profile.layout).toEqual({ duration: 0.12 });
      expect(profile.collapse).toEqual({ duration: 0.12 });
      expect(profile.panel).toEqual({ duration: 0.12 });
      expect(profile.press).toEqual({ duration: 0.12 });
      expect(profile.whileHover).toEqual({});
      expect(profile.whileTap).toEqual({});
      expect(profile.liquidBlurKeyframes).toBeNull();
    }
  });
});
