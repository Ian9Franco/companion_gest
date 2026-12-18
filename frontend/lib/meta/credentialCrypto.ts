import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;
const AAD_PREFIX = "meta-credential:";

function credentialAad(flavorId: string): Buffer {
  return Buffer.from(`${AAD_PREFIX}${flavorId}`, "utf8");
}

/** Reads META_TOKEN_ENCRYPTION_KEY (base64, 32 bytes). Never exposed to the client. */
export function getMetaEncryptionKey(): Buffer | null {
  const raw = process.env.META_TOKEN_ENCRYPTION_KEY?.trim();
  if (!raw) return null;
  const key = Buffer.from(raw, "base64");
  return key.length === KEY_BYTES ? key : null;
}

export function hasMetaEncryptionKey(): boolean {
  return getMetaEncryptionKey() !== null;
}

export function sealMetaToken(token: string, flavorId: string): string {
  const key = getMetaEncryptionKey();
  if (!key) {
    throw new Error(
      "META_TOKEN_ENCRYPTION_KEY no está configurada o no es una clave base64 de 32 bytes.",
    );
  }
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(credentialAad(flavorId));
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

export function unsealMetaToken(sealed: string, flavorId: string): string {
  const key = getMetaEncryptionKey();
  if (!key) {
    throw new Error(
      "META_TOKEN_ENCRYPTION_KEY no está configurada o no es una clave base64 de 32 bytes.",
    );
  }
  const payload = Buffer.from(sealed, "base64url");
  if (payload.length < IV_BYTES + TAG_BYTES) {
    throw new Error("Token de Meta cifrado inválido.");
  }
  const iv = payload.subarray(0, IV_BYTES);
  const tag = payload.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
  const data = payload.subarray(IV_BYTES + TAG_BYTES);
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAAD(credentialAad(flavorId));
  decipher.setAuthTag(tag);
  try {
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("No se pudo descifrar el token de Meta para este flavor.");
  }
}

/** Non-reversible SHA-256 fingerprint for audit/rotation checks (never the token). */
export function fingerprintMetaToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
