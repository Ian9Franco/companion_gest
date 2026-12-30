import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const KEY_BYTES = 32;
const AAD_PREFIX = "ai-credential:";

function credentialAad(flavorId: string): Buffer {
  return Buffer.from(`${AAD_PREFIX}${flavorId}`, "utf8");
}

/**
 * Lee `AI_CREDENTIAL_ENCRYPTION_KEY` (32 bytes base64).
 * Si no está definida, usa `META_TOKEN_ENCRYPTION_KEY` como fallback compatible.
 */
export function getAiEncryptionKey(): Buffer | null {
  const raw =
    process.env.AI_CREDENTIAL_ENCRYPTION_KEY?.trim() ||
    process.env.META_TOKEN_ENCRYPTION_KEY?.trim();
  if (!raw) return null;
  const key = Buffer.from(raw, "base64");
  return key.length === KEY_BYTES ? key : null;
}

export function hasAiEncryptionKey(): boolean {
  return getAiEncryptionKey() !== null;
}

export function sealAiApiKey(apiKey: string, flavorId: string): string {
  const key = getAiEncryptionKey();
  if (!key) {
    throw new Error(
      "AI_CREDENTIAL_ENCRYPTION_KEY (o META_TOKEN_ENCRYPTION_KEY) no está configurada o no es base64 de 32 bytes.",
    );
  }
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(credentialAad(flavorId));
  const encrypted = Buffer.concat([cipher.update(apiKey, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

export function unsealAiApiKey(sealed: string, flavorId: string): string {
  const key = getAiEncryptionKey();
  if (!key) {
    throw new Error(
      "AI_CREDENTIAL_ENCRYPTION_KEY (o META_TOKEN_ENCRYPTION_KEY) no está configurada o no es base64 de 32 bytes.",
    );
  }
  const payload = Buffer.from(sealed, "base64url");
  if (payload.length < IV_BYTES + TAG_BYTES) {
    throw new Error("Credencial de IA cifrada inválida.");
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
    throw new Error("No se pudo descifrar la API key de IA para este flavor.");
  }
}

export function fingerprintAiApiKey(apiKey: string): string {
  return createHash("sha256").update(apiKey, "utf8").digest("hex");
}

export function aiKeyLast4(apiKey: string): string {
  const trimmed = apiKey.trim();
  return trimmed.length >= 4 ? trimmed.slice(-4) : trimmed;
}
