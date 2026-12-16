export function getMetaApiVersion(): string {
  return (process.env.META_API_VERSION?.trim() || "v21.0").replace(/^v?/, "v");
}

export function getMetaSystemUserToken(): string | null {
  const token = process.env.META_SYSTEM_USER_TOKEN?.trim();
  return token || null;
}

export function isMetaAdsConfigured(): boolean {
  const system = getMetaSystemUserToken();
  const user = process.env.META_USER_TOKEN?.trim();
  return Boolean(system || user);
}

export function getCronSecret(): string | null {
  const s = process.env.CRON_SECRET?.trim();
  return s || null;
}