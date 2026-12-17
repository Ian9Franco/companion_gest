export function getMetaApiVersion(): string {
  return (process.env.META_API_VERSION?.trim() || "v21.0").replace(/^v?/, "v");
}

export function getCronSecret(): string | null {
  const s = process.env.CRON_SECRET?.trim();
  return s || null;
}