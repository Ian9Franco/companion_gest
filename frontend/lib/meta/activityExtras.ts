import type { MetaFieldDiff } from "@/lib/meta/syncChanges";

type ExtraPayload = {
  old_value?: unknown;
  new_value?: unknown;
  type?: string;
  field?: string;
};

export function parseActivityExtraData(
  raw: string | Record<string, unknown> | undefined | null,
): ExtraPayload | null {
  if (raw == null) return null;
  let obj: Record<string, unknown>;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (!parsed || typeof parsed !== "object") return null;
      obj = parsed as Record<string, unknown>;
    } catch {
      return null;
    }
  } else {
    obj = raw;
  }
  return obj;
}

const META_STATUS_TO_DOSSIER: Record<string, string> = {
  ACTIVE: "activo",
  PAUSED: "pausado",
  CAMPAIGN_PAUSED: "pausado",
  ADSET_PAUSED: "pausado",
  DISAPPROVED: "borrador",
  PENDING_REVIEW: "borrador",
  PENDING_BILLING_INFO: "borrador",
  IN_PROCESS: "borrador",
  WITH_ISSUES: "borrador",
};

function normalizeStatusToken(value: unknown): string | undefined {
  if (value == null) return undefined;
  const s = String(value).trim();
  if (!s) return undefined;
  const upper = s.toUpperCase();
  if (META_STATUS_TO_DOSSIER[upper]) return META_STATUS_TO_DOSSIER[upper];
  const lower = s.toLowerCase();
  if (["activo", "activa", "pausado", "pausada", "borrador"].includes(lower)) return lower;
  return s;
}

/** Map Meta /activities extra_data into dossier-style field diffs (no extra API calls). */
export function fieldDiffsFromActivityExtra(
  raw: string | Record<string, unknown> | undefined | null,
  hintedField?: string,
): MetaFieldDiff[] {
  const extra = parseActivityExtraData(raw);
  if (!extra) return [];

  const type = String(extra.type ?? extra.field ?? hintedField ?? "").toLowerCase();
  const oldRaw = extra.old_value;
  const newRaw = extra.new_value;
  if (oldRaw == null && newRaw == null) return [];

  let field = hintedField;
  if (!field) {
    if (type.includes("budget")) field = "dailyBudget";
    else if (type.includes("status") || type === "delivery") field = "status";
    else if (type.includes("name")) field = "name";
    else field = type || "status";
  }

  const before =
    field === "status" ? normalizeStatusToken(oldRaw) : oldRaw != null ? String(oldRaw) : undefined;
  const after =
    field === "status" ? normalizeStatusToken(newRaw) : newRaw != null ? String(newRaw) : undefined;

  if (!before && !after) return [];
  return [{ field, before, after }];
}