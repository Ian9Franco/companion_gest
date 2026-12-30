"use client";

import { useCallback, useEffect, useRef } from "react";
import { hasAnyPlannerDraft } from "@/lib/plannerDraftCache";
import { flushPlannerDrafts, type PlannerDraftFlushDeps } from "@/lib/plannerDraftFlush";

const IDLE_MS = 30_000;

/**
 * Auto-guarda borradores del planificador al salir de la vista, tras 30s sin ediciones,
 * o al cerrar/ocultar la pestaña.
 */
export function usePlannerDraftAutoSave(deps: PlannerDraftFlushDeps) {
  const depsRef = useRef(deps);
  useEffect(() => {
    depsRef.current = deps;
  });

  const idleTimerRef = useRef<number | null>(null);

  const flush = useCallback(() => {
    const d = depsRef.current;
    if (!d.flavorId || !hasAnyPlannerDraft(d.flavorId)) return { tasksSaved: 0, presetsSaved: 0 };
    return flushPlannerDrafts(d);
  }, []);

  const scheduleIdleFlush = useCallback(() => {
    if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    const flavorId = depsRef.current.flavorId;
    if (!flavorId || !hasAnyPlannerDraft(flavorId)) return;

    idleTimerRef.current = window.setTimeout(() => {
      flush();
    }, IDLE_MS);
  }, [flush]);

  useEffect(() => {
    const onDraftChanged = () => scheduleIdleFlush();
    window.addEventListener("companion-planner-draft", onDraftChanged);
    scheduleIdleFlush();
    return () => {
      window.removeEventListener("companion-planner-draft", onDraftChanged);
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [scheduleIdleFlush, deps.flavorId]);

  useEffect(() => {
    const onPageHide = () => flush();
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, [flush]);

  useEffect(() => {
    return () => {
      flush();
    };
  }, [flush]);
}