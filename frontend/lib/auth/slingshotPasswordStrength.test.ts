import { describe, expect, it } from "vitest";
import { ratePassword } from "@/components/ui/slingshot-field";

describe("ratePassword (change-password mode)", () => {
  it("treats >= minLength as strong when strictStrength is false", () => {
    const pwd = "summer2024!";
    const strict = ratePassword(pwd, 8, [], true);
    const relaxed = ratePassword(pwd, 8, [], false);
    expect(strict.strong).toBe(false);
    expect(relaxed.strong).toBe(true);
  });

  it("keeps short passwords weak in relaxed mode", () => {
    expect(ratePassword("abc", 8, [], false).strong).toBe(false);
  });
});