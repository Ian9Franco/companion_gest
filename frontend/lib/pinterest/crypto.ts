import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;

/**
 * Lee PINTEREST_TOKEN_ENCRYPTION_KEY (base64 de 32 bytes).
 * Nunca se expone al frontend.
 */
export function getPinterestEncryptionKey(): Buffer | null {
  const raw = process.env.PINTEREST_TOKEN_ENCRYPTION_KEY?.trim();
  if (!raw) return null;
  const key = Buffer.from(raw, "base64");
  return key.length === KEY_BYTES ? key : null;
}

export function hasPinterestEncryptionKey(): boolean {
  return getPinterestEncryptionKey() !== null;
}

/** Cifra un secreto (token o cookie state OAuth) con AES-256-GCM y AAD contextual. */
export function sealPinterestSecret(secret: string, aadContext: string): string {
  const key = getPinterestEncryptionKey();
  if (!key) {
    throw new Error(
      "PINTEREST_TOKEN_ENCRYPTION_KEY no está configurada o no es una clave base64 de 32 bytes.",
    );
  }
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(Buffer.from(`pinterest:${aadContext}`, "utf8"));
  const encrypted = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

/** Descifra un secreto cifrado con `sealPinterestSecret`. */
export function unsealPinterestSecret(sealed: string, aadContext: string): string {
  const key = getPinterestEncryptionKey();
  if (!key) {
    throw new Error(
      "PINTEREST_TOKEN_ENCRYPTION_KEY no está configurada o no es una clave base64 de 32 bytes.",
    );
  }
  const payload = Buffer.from(sealed, "base64url");
  if (payload.length < IV_BYTES + TAG_BYTES) {
    throw new Error("Secreto cifrado de Pinterest inválido.");
  }
  const iv = payload.subarray(0, IV_BYTES);
  const tag = payload.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
  const data = payload.subarray(IV_BYTES + TAG_BYTES);
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAAD(Buffer.from(`pinterest:${aadContext}`, "utf8"));
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("No se pudo descifrar el secreto de Pinterest para este contexto.");
  }
}
