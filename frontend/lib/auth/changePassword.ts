export const MIN_PASSWORD_LENGTH = 8;

export type ChangePasswordFieldErrors = {
  current?: string;
  newPassword?: string;
  repeat?: string;
};

/** Validación del formulario de cambio de contraseña (cliente). */
export function changePasswordFormErrors(
  currentPassword: string,
  newPassword: string,
  repeatPassword: string
): ChangePasswordFieldErrors {
  const errors: ChangePasswordFieldErrors = {};

  if (!currentPassword) {
    errors.current = "Ingresá tu contraseña actual.";
  }

  if (!newPassword) {
    errors.newPassword = "Ingresá la nueva contraseña.";
  } else if (newPassword.length < MIN_PASSWORD_LENGTH) {
    errors.newPassword = `La nueva contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  } else if (currentPassword && newPassword === currentPassword) {
    errors.newPassword = "La nueva contraseña tiene que ser distinta de la actual.";
  }

  if (!repeatPassword) {
    errors.repeat = "Repetí la nueva contraseña.";
  } else if (newPassword && repeatPassword !== newPassword) {
    errors.repeat = "Las contraseñas nuevas no coinciden.";
  }

  return errors;
}

export function hasChangePasswordFormErrors(errors: ChangePasswordFieldErrors): boolean {
  return Boolean(errors.current || errors.newPassword || errors.repeat);
}

/** Validación mínima para enviar al servidor (sin repetir). */
export function changePasswordPayloadErrors(
  currentPassword: string,
  newPassword: string
): { current?: string; newPassword?: string } {
  const form = changePasswordFormErrors(currentPassword, newPassword, newPassword);
  return { current: form.current, newPassword: form.newPassword };
}