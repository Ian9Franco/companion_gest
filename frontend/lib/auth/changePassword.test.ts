import { describe, expect, it } from "vitest";
import {
  changePasswordFormErrors,
  changePasswordPayloadErrors,
  hasChangePasswordFormErrors,
} from "./changePassword";

describe("changePasswordFormErrors", () => {
  it("rejects empty fields", () => {
    const errors = changePasswordFormErrors("", "", "");
    expect(errors.current).toBeTruthy();
    expect(errors.newPassword).toBeTruthy();
    expect(errors.repeat).toBeTruthy();
    expect(hasChangePasswordFormErrors(errors)).toBe(true);
  });

  it("requires minimum length for new password", () => {
    const errors = changePasswordFormErrors("old-pass-1", "short", "short");
    expect(errors.newPassword).toMatch(/8 caracteres/);
  });

  it("requires new password to differ from current", () => {
    const pwd = "same-password";
    const errors = changePasswordFormErrors(pwd, pwd, pwd);
    expect(errors.newPassword).toMatch(/distinta/);
  });

  it("requires repeat to match new password", () => {
    const errors = changePasswordFormErrors(
      "current-ok-1",
      "new-password",
      "new-password-x"
    );
    expect(errors.repeat).toMatch(/no coinciden/);
  });

  it("accepts valid input", () => {
    const errors = changePasswordFormErrors(
      "current-ok-1",
      "new-password",
      "new-password"
    );
    expect(hasChangePasswordFormErrors(errors)).toBe(false);
  });
});

describe("changePasswordPayloadErrors", () => {
  it("mirrors server-side rules without repeat field", () => {
    expect(changePasswordPayloadErrors("", "x").newPassword).toBeTruthy();
    expect(changePasswordPayloadErrors("same-pass", "same-pass").newPassword).toMatch(
      /distinta/
    );
  });
});