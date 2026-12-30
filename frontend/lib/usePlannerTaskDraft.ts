"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { TaskItem } from "@/lib/types";
import { useAppStore } from "@/lib/store";
import {
  clearTaskDraft,
  getTaskDraftPatch,
  mergeTaskWithDraft,
  setTaskDraftPatch,
} from "@/lib/plannerDraftCache";

export function usePlannerTaskDraft(task: TaskItem | undefined, flavorId: string | null) {
  const { updateTaskFields } = useAppStore();
  const [tick, setTick] = useState(0);

  const serverTask = task;

  const draftTask = useMemo(() => {
    if (!serverTask || !flavorId) return serverTask;
    void tick;
    const patch = getTaskDraftPatch(flavorId, serverTask.id);
    return mergeTaskWithDraft(serverTask, patch);
  }, [serverTask, flavorId, tick]);

  const isDirty = useMemo(() => {
    if (!serverTask || !flavorId) return false;
    void tick;
    const patch = getTaskDraftPatch(flavorId, serverTask.id);
    return Boolean(patch && Object.keys(patch).length > 0);
  }, [serverTask, flavorId, tick]);

  useEffect(() => {
    const t = window.setTimeout(() => setTick((n) => n + 1), 0);
    return () => window.clearTimeout(t);
  }, [serverTask?.id, flavorId]);

  useEffect(() => {
    const onDraft = () => setTick((n) => n + 1);
    window.addEventListener("companion-planner-draft", onDraft);
    return () => window.removeEventListener("companion-planner-draft", onDraft);
  }, []);

  const patchDraft = useCallback(
    (patch: Partial<TaskItem>) => {
      if (!serverTask || !flavorId) return;
      setTaskDraftPatch(flavorId, serverTask.id, patch);
      setTick((n) => n + 1);
    },
    [serverTask, flavorId]
  );

  const saveDraft = useCallback(() => {
    if (!serverTask || !flavorId || !draftTask) return false;
    const patch = getTaskDraftPatch(flavorId, serverTask.id);
    if (!patch || Object.keys(patch).length === 0) return false;
    updateTaskFields(serverTask.id, patch);
    clearTaskDraft(flavorId, serverTask.id);
    setTick((n) => n + 1);
    return true;
  }, [serverTask, flavorId, draftTask, updateTaskFields]);

  const discardDraft = useCallback(() => {
    if (!serverTask || !flavorId) return;
    clearTaskDraft(flavorId, serverTask.id);
    setTick((n) => n + 1);
  }, [serverTask, flavorId]);

  return {
    draftTask,
    patchDraft,
    saveDraft,
    discardDraft,
    isDirty,
  };
}