import type {
  ClientPublicationPreset,
  ClientPublishLinkSlot,
  PublishPlatform,
  TaskItem,
} from "@/lib/types";

const SLOT_RE = /\{\{slot:([a-z0-9_-]+)\}\}/gi;

const WEEKDAY_LABELS = ["Do", "Lu", "Ma", "Mi", "Ju", "Vi", "Sa"];

/** Enlaces de ejemplo heredados (fngest); se quitan si están vacíos al cargar el panel. */
export const LEGACY_EXAMPLE_LINK_KEYS = new Set([
  "mesas",
  "mesas_vip",
  "anticipadas",
  "publicas",
  "publica",
]);

export function formatPresetWeekdaySummary(weekdays: number[]): string {
  if (weekdays.length === 0) return "Sin día";
  return [...weekdays]
    .sort((a, b) => a - b)
    .map((d) => WEEKDAY_LABELS[d] ?? "?")
    .join(", ");
}

export function stripLegacyExampleLinkSlots(
  slots: ClientPublishLinkSlot[]
): ClientPublishLinkSlot[] {
  return slots.filter((slot) => {
    const key = slot.key.toLowerCase();
    if (!LEGACY_EXAMPLE_LINK_KEYS.has(key)) return true;
    return slot.url.trim().length > 0;
  });
}

export function ensureMinimalPublishLinkSlots(
  slots: ClientPublishLinkSlot[]
): ClientPublishLinkSlot[] {
  const cleaned = stripLegacyExampleLinkSlots(slots);
  if (cleaned.length > 0) return cleaned;
  return [
    {
      id: "reservas-default",
      key: "reservas",
      label: "Reservas",
      url: "",
    },
  ];
}

export function taskHasPresetTag(task: TaskItem, presetId: string): boolean {
  return Boolean(task.tags?.includes(`preset:${presetId}`));
}

/** Crea filas borrador para días del mes que coinciden con rutinas y aún no tienen entrada con ese preset. */
export function listMissingPresetDraftSlots(
  tasks: TaskItem[],
  clientId: string,
  month: number,
  year: number,
  presets: ClientPublicationPreset[]
): { day: number; preset: ClientPublicationPreset }[] {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const slots: { day: number; preset: ClientPublicationPreset }[] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const jsWeekday = new Date(year, month, day).getDay();
    for (const preset of presetsForWeekday(presets, jsWeekday)) {
      const exists = tasks.some(
        (t) =>
          t.clientId === clientId &&
          t.planYear === year &&
          t.planMonth === month &&
          t.planDay === day &&
          taskHasPresetTag(t, preset.id)
      );
      if (!exists) slots.push({ day, preset });
    }
  }
  return slots;
}

export function expandPublicationTemplate(
  template: string,
  slots: ClientPublishLinkSlot[],
  startTime?: string
): string {
  const slotMap = new Map(slots.map((s) => [s.key.toLowerCase(), s.url.trim()]));
  let text = template.replace(/\{\{hora\}\}/gi, startTime?.trim() || "").replace(
    SLOT_RE,
    (_, key: string) => slotMap.get(String(key).toLowerCase()) || `{{slot:${key}}}`
  );
  text = text.replace(/\n{3,}/g, "\n\n").trim();
  return text;
}

/** Título tipo fngest: `2026-12-05-Clip_…` */
export function publicationReferenceTitle(
  ctx: { year: number; month: number; day: number },
  preset?: ClientPublicationPreset | null
): string {
  const date = `${ctx.year}-${String(ctx.month + 1).padStart(2, "0")}-${String(ctx.day).padStart(2, "0")}`;
  if (!preset) return "Sin título";
  const suffix = preset.referenceSuffix?.trim();
  if (suffix) return `${date}-${suffix}`;
  return `${date}-`;
}

export function presetDefaultLocalPaths(preset?: ClientPublicationPreset | null): string[] {
  const path = preset?.localPath?.trim();
  return path ? [path] : [];
}

export function presetsForWeekday(
  presets: ClientPublicationPreset[] | undefined,
  jsWeekday: number
): ClientPublicationPreset[] {
  return (presets ?? []).filter((p) => p.weekdays.includes(jsWeekday));
}

export function presetTaskPatch(
  preset: ClientPublicationPreset,
  slots: ClientPublishLinkSlot[],
  ctx: { year: number; month: number; day: number; dayIndex: number }
): Partial<TaskItem> {
  const dueDate = `${ctx.year}-${String(ctx.month + 1).padStart(2, "0")}-${String(ctx.day).padStart(2, "0")}`;
  const internalNotes = expandPublicationTemplate(
    preset.internalNotes,
    slots,
    preset.startTime
  );
  const notes = preset.notes
    ? expandPublicationTemplate(preset.notes, slots, preset.startTime)
    : "";
  const platforms = (preset.platforms ?? ["IG"]) as PublishPlatform[];
  const platformStatuses = Object.fromEntries(
    platforms.map((id) => [id, "pendiente" as const])
  );
  return {
    startTime: preset.startTime || "10:00",
    endTime: preset.endTime || preset.startTime || "11:00",
    internalNotes,
    notes,
    ...(preset.contentType ? { contentType: preset.contentType } : {}),
    platforms,
    platformStatuses,
    planYear: ctx.year,
    planMonth: ctx.month,
    planDay: ctx.day,
    dayIndex: ctx.dayIndex,
    dueDate,
    tags: [`preset:${preset.id}`],
    localPaths: presetDefaultLocalPaths(preset),
  };
}

/** Reaplica plantillas cuando cambia un enlace compartido del cliente. */
export function propagateSlotUrl(
  tasks: TaskItem[],
  clientId: string,
  month: number,
  year: number,
  presets: ClientPublicationPreset[],
  slots: ClientPublishLinkSlot[]
): { id: string; internalNotes: string; notes: string }[] {
  const updates: { id: string; internalNotes: string; notes: string }[] = [];
  for (const task of tasks) {
    if (task.clientId !== clientId || task.planMonth !== month || task.planYear !== year) continue;
    const presetId = task.tags?.find((t) => t.startsWith("preset:"))?.slice(7);
    const preset = presets.find((p) => p.id === presetId);
    if (!preset) continue;
    updates.push({
      id: task.id,
      internalNotes: expandPublicationTemplate(preset.internalNotes, slots, preset.startTime),
      notes: preset.notes
        ? expandPublicationTemplate(preset.notes, slots, preset.startTime)
        : (task.notes ?? ""),
    });
  }
  return updates;
}

/** Clave estable para `{{slot:clave}}` a partir del nombre visible del enlace. */
export function linkSlotKeyFromLabel(label: string, taken: string[]): string {
  const base =
    label
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || "enlace";
  const used = new Set(taken.map((k) => k.toLowerCase()));
  let key = base;
  let n = 2;
  while (used.has(key)) {
    key = `${base}_${n}`;
    n += 1;
  }
  return key;
}