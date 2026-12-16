"use client";

import type { Client, ClientDossier, ClientPublicationPreset, TaskItem } from "@/lib/types";
import {
  ensureMinimalPublishLinkSlots,
  listMissingPresetDraftSlots,
  presetTaskPatch,
  publicationReferenceTitle,
  stripLegacyExampleLinkSlots,
} from "@/lib/publicationPresets";
import {
  clearClientPresetsDraft,
  clearTaskDraft,
  getClientPresetsDraft,
  getTaskDraftPatch,
  listClientPresetDraftClientIds,
  listTaskDraftIds,
} from "@/lib/plannerDraftCache";

export type PlannerDraftFlushDeps = {
  flavorId: string | null;
  tasks: TaskItem[];
  clients: Client[];
  plannerMonth: number;
  plannerYear: number;
  activeFlavorServices: string[];
  updateTaskFields: (taskId: string, patch: Partial<TaskItem>) => void;
  patchClientDossier: (
    clientId: string,
    updater: (dossier: ClientDossier) => ClientDossier
  ) => void;
  addTask: (task: Omit<TaskItem, "id" | "createdBy">) => string;
};

function createMissingDraftsForClient(
  deps: PlannerDraftFlushDeps,
  clientId: string,
  presetSnap: ClientPublicationPreset[],
  slotSnap: ReturnType<typeof ensureMinimalPublishLinkSlots>
) {
  if (presetSnap.length === 0) return;
  const { tasks, plannerMonth, plannerYear, addTask, activeFlavorServices } = deps;
  const missing = listMissingPresetDraftSlots(
    tasks,
    clientId,
    plannerMonth,
    plannerYear,
    presetSnap
  );
  for (const { day, preset } of missing) {
    const jsDay = new Date(plannerYear, plannerMonth, day).getDay();
    const dayIndex = jsDay === 0 ? 6 : jsDay - 1;
    const presetFields = presetTaskPatch(preset, slotSnap, {
      year: plannerYear,
      month: plannerMonth,
      day,
      dayIndex,
    });
    addTask({
      clientId,
      itemType: "publication",
      title: publicationReferenceTitle({ year: plannerYear, month: plannerMonth, day }, preset),
      description: "",
      status: "borrador",
      priority: "media",
      category: activeFlavorServices[0] ?? "Gestión de Redes",
      contentType: preset.contentType ?? "Flyer",
      platforms: ["IG"],
      platformStatuses: { IG: "pendiente" },
      pubCount: 0,
      disCount: 0,
      vidCount: 0,
      progress: 0,
      notes: "",
      internalNotes: "",
      planYear: plannerYear,
      planMonth: plannerMonth,
      planDay: day,
      dayIndex,
      durationDays: 1,
      startTime: "10:00",
      endTime: "11:00",
      dueDate: `${plannerYear}-${String(plannerMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
      assigneeIds: [],
      tags: [],
      localPaths: [],
      subtasks: [],
      ...presetFields,
    });
  }
}

/** Persiste todos los borradores locales del planificador al workspace (Supabase vía store). */
export function flushPlannerDrafts(deps: PlannerDraftFlushDeps): {
  tasksSaved: number;
  presetsSaved: number;
} {
  const { flavorId, updateTaskFields, patchClientDossier } = deps;
  if (!flavorId) return { tasksSaved: 0, presetsSaved: 0 };

  let tasksSaved = 0;
  for (const taskId of listTaskDraftIds(flavorId)) {
    const patch = getTaskDraftPatch(flavorId, taskId);
    if (!patch || Object.keys(patch).length === 0) continue;
    updateTaskFields(taskId, patch);
    clearTaskDraft(flavorId, taskId);
    tasksSaved += 1;
  }

  let presetsSaved = 0;
  for (const clientId of listClientPresetDraftClientIds(flavorId)) {
    const cached = getClientPresetsDraft(flavorId, clientId);
    if (!cached) continue;
    const slots = ensureMinimalPublishLinkSlots(
      stripLegacyExampleLinkSlots(cached.publishLinkSlots)
    );
    patchClientDossier(clientId, (d) => ({
      ...d,
      publishLinkSlots: slots,
      publicationPresets: cached.publicationPresets,
      plannerAutoCreateDrafts: Boolean(cached.plannerAutoCreateDrafts),
    }));
    clearClientPresetsDraft(flavorId, clientId);
    presetsSaved += 1;
    if (cached.plannerAutoCreateDrafts && cached.publicationPresets.length > 0) {
      createMissingDraftsForClient(deps, clientId, cached.publicationPresets, slots);
    }
  }

  return { tasksSaved, presetsSaved };
}