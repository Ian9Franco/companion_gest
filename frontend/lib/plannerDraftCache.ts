"use client";

import type {
  ClientPublicationPreset,
  ClientPublishLinkSlot,
  TaskItem,
} from "@/lib/types";

const STORAGE_PREFIX = "companion_planner_draft_v1_";

export type ClientPresetsDraft = {
  publishLinkSlots: ClientPublishLinkSlot[];
  publicationPresets: ClientPublicationPreset[];
  plannerAutoCreateDrafts?: boolean;
  savedAt: number;
};

type PlannerDraftBucket = {
  /** Parches parciales sobre la tarea persistida (solo lo editado en el inspector). */
  tasks: Record<string, Partial<TaskItem> & { savedAt?: number }>;
  clientPresets: Record<string, ClientPresetsDraft>;
};

const memory = new Map<string, PlannerDraftBucket>();

function key(flavorId: string) {
  return `${STORAGE_PREFIX}${flavorId}`;
}

function emptyBucket(): PlannerDraftBucket {
  return { tasks: {}, clientPresets: {} };
}

function readBucket(flavorId: string): PlannerDraftBucket {
  if (!flavorId) return emptyBucket();
  const cached = memory.get(flavorId);
  if (cached) return cached;
  if (typeof window === "undefined") return emptyBucket();
  try {
    const raw = localStorage.getItem(key(flavorId));
    if (!raw) {
      const empty = emptyBucket();
      memory.set(flavorId, empty);
      return empty;
    }
    const parsed = JSON.parse(raw) as PlannerDraftBucket;
    const bucket: PlannerDraftBucket = {
      tasks: parsed.tasks && typeof parsed.tasks === "object" ? parsed.tasks : {},
      clientPresets:
        parsed.clientPresets && typeof parsed.clientPresets === "object"
          ? parsed.clientPresets
          : {},
    };
    memory.set(flavorId, bucket);
    return bucket;
  } catch {
    return emptyBucket();
  }
}

function notifyPlannerDraftChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("companion-planner-draft"));
  }
}

function writeBucket(flavorId: string, bucket: PlannerDraftBucket) {
  if (!flavorId || typeof window === "undefined") return;
  memory.set(flavorId, bucket);
  try {
    localStorage.setItem(key(flavorId), JSON.stringify(bucket));
  } catch {
    // quota
  }
  notifyPlannerDraftChanged();
}

export function getTaskDraftPatch(flavorId: string, taskId: string): Partial<TaskItem> | null {
  const row = readBucket(flavorId).tasks[taskId];
  if (!row) return null;
  const { savedAt: _s, ...patch } = row;
  return patch;
}

export function hasTaskDraft(flavorId: string, taskId: string): boolean {
  return Boolean(readBucket(flavorId).tasks[taskId]);
}

export function listTaskDraftIds(flavorId: string): string[] {
  if (!flavorId) return [];
  return Object.keys(readBucket(flavorId).tasks);
}

export function listClientPresetDraftClientIds(flavorId: string): string[] {
  if (!flavorId) return [];
  return Object.keys(readBucket(flavorId).clientPresets);
}

/** Última edición en borrador (ms); null si no hay borradores. */
export function getPlannerDraftActivityAt(flavorId: string): number | null {
  if (!flavorId) return null;
  const bucket = readBucket(flavorId);
  let max = 0;
  for (const row of Object.values(bucket.tasks)) {
    if (row.savedAt && row.savedAt > max) max = row.savedAt;
  }
  for (const row of Object.values(bucket.clientPresets)) {
    if (row.savedAt > max) max = row.savedAt;
  }
  return max > 0 ? max : null;
}

export function hasAnyPlannerDraft(flavorId: string): boolean {
  if (!flavorId) return false;
  const bucket = readBucket(flavorId);
  return (
    Object.keys(bucket.tasks).length > 0 || Object.keys(bucket.clientPresets).length > 0
  );
}

export function setTaskDraftPatch(
  flavorId: string,
  taskId: string,
  patch: Partial<TaskItem>
) {
  const bucket = readBucket(flavorId);
  const prev = bucket.tasks[taskId] ?? {};
  const { savedAt: _p, ...prevPatch } = prev;
  bucket.tasks[taskId] = {
    ...prevPatch,
    ...patch,
    savedAt: Date.now(),
  };
  writeBucket(flavorId, bucket);
}

export function clearTaskDraft(flavorId: string, taskId: string) {
  const bucket = readBucket(flavorId);
  if (!bucket.tasks[taskId]) return;
  delete bucket.tasks[taskId];
  writeBucket(flavorId, bucket);
}

export function getClientPresetsDraft(
  flavorId: string,
  clientId: string
): ClientPresetsDraft | null {
  return readBucket(flavorId).clientPresets[clientId] ?? null;
}

export function hasClientPresetsDraft(flavorId: string, clientId: string): boolean {
  return Boolean(readBucket(flavorId).clientPresets[clientId]);
}

export function setClientPresetsDraft(
  flavorId: string,
  clientId: string,
  draft: Omit<ClientPresetsDraft, "savedAt">
) {
  const bucket = readBucket(flavorId);
  bucket.clientPresets[clientId] = { ...draft, savedAt: Date.now() };
  writeBucket(flavorId, bucket);
}

export function clearClientPresetsDraft(flavorId: string, clientId: string) {
  const bucket = readBucket(flavorId);
  if (!bucket.clientPresets[clientId]) return;
  delete bucket.clientPresets[clientId];
  writeBucket(flavorId, bucket);
}

/** Fusiona tarea remota + borrador local del inspector. */
const CLEARABLE_COUNT_KEYS = ["pubCount", "disCount", "vidCount"] as const;

export function mergeTaskWithDraft(base: TaskItem, patch: Partial<TaskItem> | null): TaskItem {
  if (!patch || Object.keys(patch).length === 0) return base;
  const next: TaskItem = { ...base, ...patch };
  for (const key of CLEARABLE_COUNT_KEYS) {
    if (key in patch && (patch as Record<string, unknown>)[key] === null) {
      delete next[key];
    }
  }
  return next;
}