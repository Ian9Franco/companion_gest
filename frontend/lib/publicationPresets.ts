import type {
  ClientPublicationPreset,
  ClientPublishLinkSlot,
  PublishPlatform,
  TaskItem,
} from "@/lib/types";

const SLOT_RE = /\{\{slot:([a-z0-9_-]+)\}\}/gi;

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