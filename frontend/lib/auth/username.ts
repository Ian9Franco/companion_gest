/** 3–30 chars, lowercase letters, digits, dot, underscore, hyphen. */
export const USERNAME_PATTERN = /^[a-z0-9._-]{3,30}$/;

export function normalizeUsernameInput(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidUsername(raw: string): boolean {
  const normalized = normalizeUsernameInput(raw);
  return USERNAME_PATTERN.test(normalized);
}

export function usernameValidationMessage(raw: string): string | null {
  const normalized = normalizeUsernameInput(raw);
  if (!normalized) return null;
  if (normalized.length < 3 || normalized.length > 30) {
    return "El usuario debe tener entre 3 y 30 caracteres.";
  }
  if (!USERNAME_PATTERN.test(normalized)) {
    return "Solo letras minúsculas, números, punto, guión y guión bajo.";
  }
  return null;
}