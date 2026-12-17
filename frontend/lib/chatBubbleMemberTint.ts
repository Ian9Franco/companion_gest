/** Hex de color de perfil válido para tintar burbujas de chat. */
const PROFILE_HEX = /^#[0-9A-Fa-f]{6}$/;

/**
 * Devuelve el color de perfil si es un hex de 6 dígitos; si no, null (burbuja neutral).
 */
export function memberBubbleTintColor(color: string | undefined | null): string | null {
  if (!color) return null;
  const trimmed = color.trim();
  return PROFILE_HEX.test(trimmed) ? trimmed : null;
}