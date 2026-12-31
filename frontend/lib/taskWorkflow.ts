import {
  parseVerification,
  type PlannerVerification,
} from "./planner/verification";
import {
  AD_PLATFORMS,
  isAdEntry,
  parseAdPlan,
  serializeAdPlan,
  summarizeAdPlatformStatus,
  type AdPlanDetails,
} from "./planner/adEntry";
import {
  PUBLISH_PLATFORMS,
  TASK_STATUS_META,
  type TaskItem,
  type TaskStatus,
  type PublishPlatform,
  type PlatformPublishStatus,
} from "./types";

export const publishing = {
  pendiente: { label: "Pendiente", bg: "#F2EFE9", fg: "#57534E" },
  planificada: { label: "Planificada", bg: "#E5DEFF", fg: "#5B21B6" },
  programada: { label: "Programada", bg: "#FFEDD5", fg: "#9A3412" },
  parcial: { label: "Parcial", bg: "#DBEAFE", fg: "#1E40AF" },
  publicada: { label: "Publicada", bg: "#DCFCE7", fg: "#166534" },
  cancelada: { label: "Cancelada", bg: "#FEE2E2", fg: "#991B1B" },
};
export type PublicationState = keyof typeof publishing;
export type StageChange = { by: string; at: string };
export type Workflow = {
  publicationStatus?: PublicationState;
  productionChange?: StageChange;
  publicationChange?: StageChange;
  adPlan?: AdPlanDetails;
  verification?: PlannerVerification;
};

export function hasPublication(task: TaskItem) {
  return task.itemType !== "task" && !task.tags?.includes("nota_interna");
}

export function productionLabel(status: TaskStatus) {
  if (status === "a_planificar" || status === "planificada") return "Por hacer";
  if (status === "completada") return "Finalizado";
  if (status === "finalizada") return "Archivada";
  return TASK_STATUS_META[status].label;
}
export function productionOptions(task: TaskItem) {
  return (Object.keys(TASK_STATUS_META) as TaskStatus[]).filter(
    (s) => !hasPublication(task) || (s !== "planificada" && s !== "finalizada"),
  );
}
function networks(t: TaskItem) {
  return PUBLISH_PLATFORMS.map((p) => p.id).filter(
    (id) => t.platforms?.includes(id) || t.platformStatuses?.[id],
  );
}
function summarize(t: TaskItem): PublicationState {
  const states = networks(t).map((id) => t.platformStatuses?.[id] ?? "pendiente");
  if (states.length && states.every((s) => s === "publicado")) return "publicada";
  if (states.includes("publicado")) return "parcial";
  if (states.includes("programado")) return "programada";
  return "pendiente";
}
export function publicationOf(task: TaskItem): PublicationState {
  if (task.publicationStatus) return task.publicationStatus;
  if (isAdEntry(task) && task.adPlan?.platforms) {
    return summarizeAdPlatformStatus(task.adPlan.platforms);
  }
  const inferred = summarize(task);
  return inferred === "pendiente" && task.status === "planificada" ? "planificada" : inferred;
}

export function isPlannerProductionTerminal(status: TaskStatus): boolean {
  return status === "completada" || status === "descartada";
}

export function isPlannerPublicationTerminal(pub: PublicationState): boolean {
  return pub === "publicada" || pub === "cancelada";
}

export type PlannerEntryRowTone = "none" | "success" | "cancelled";

/** Fondo de renglón en UI (no aplica al PDF del informe). */
export function plannerEntryRowTone(task: TaskItem): PlannerEntryRowTone {
  if (task.itemType === "task") return "none";
  if (task.tags?.includes("nota_interna")) {
    if (task.status === "descartada") return "cancelled";
    if (task.status === "completada") return "success";
    return "none";
  }
  if (task.status === "descartada" || publicationOf(task) === "cancelada") {
    return "cancelled";
  }
  if (task.status === "completada" && publicationOf(task) === "publicada") {
    return "success";
  }
  return "none";
}

export function plannerEntryRowClass(tone: PlannerEntryRowTone): string {
  if (tone === "success") return "planner-entry-row-success";
  if (tone === "cancelled") return "planner-entry-row-cancelled";
  return "";
}

/** Tachado en agenda: producción Y publicación cerradas (finalizada o cancelada). */
export function isPlannerEntryComplete(task: TaskItem): boolean {
  if (task.itemType === "task") return false;
  if (task.tags?.includes("nota_interna")) {
    return isPlannerProductionTerminal(task.status);
  }
  return (
    isPlannerProductionTerminal(task.status) &&
    isPlannerPublicationTerminal(publicationOf(task))
  );
}

export function publicationPatch(task: TaskItem, state: PublicationState): Partial<TaskItem> {
  const stage =
    state === "publicada" ? "publicado" : state === "programada" ? "programado" : "pendiente";
  if (isAdEntry(task)) {
    const adPlatforms = AD_PLATFORMS.map((p) => p.id).filter(
      (id) => task.adPlan?.platforms?.[id] !== undefined,
    );
    return {
      publicationStatus: state,
      adPlan: {
        ...(task.adPlan ?? {}),
        platforms: Object.fromEntries(adPlatforms.map((id) => [id, stage])),
      },
    };
  }
  const channels = networks(task);
  return {
    publicationStatus: state,
    platforms: channels,
    platformStatuses: Object.fromEntries(channels.map((id) => [id, stage])),
  };
}
export function channelPatch(task: TaskItem, id: PublishPlatform, remove = false): Partial<TaskItem> {
  const map = { ...task.platformStatuses };
  const was = map[id] ?? "pendiente";
  const chosen = networks(task);
  if (remove) delete map[id];
  else
    map[id] = !chosen.includes(id)
      ? "pendiente"
      : was === "pendiente"
        ? "programado"
        : was === "programado"
          ? "publicado"
          : "pendiente";
  const platforms = remove ? chosen.filter((p) => p !== id) : [...new Set([...chosen, id])];
  const next = { ...task, platforms, platformStatuses: map };
  const state = summarize(next);
  const previous = publicationOf(task);
  return {
    platforms,
    platformStatuses: map,
    publicationStatus:
      state === "pendiente" && (previous === "planificada" || previous === "cancelada")
        ? previous
        : state,
  };
}

export function recordChanges(before: TaskItem, after: TaskItem, actor?: string | null): TaskItem {
  const stamp = actor ? { by: actor, at: new Date().toISOString() } : undefined;
  const production = before.status !== after.status;
  const changed =
    publicationOf(before) !== publicationOf(after) ||
    PUBLISH_PLATFORMS.some(
      ({ id }) =>
        (before.platformStatuses?.[id] ?? "pendiente") !== (after.platformStatuses?.[id] ?? "pendiente"),
    ) ||
    AD_PLATFORMS.some(
      ({ id }) =>
        (before.adPlan?.platforms?.[id] ?? "pendiente") !== (after.adPlan?.platforms?.[id] ?? "pendiente"),
    );
  return {
    ...after,
    productionChange: production ? stamp : before.productionChange,
    publicationChange: hasPublication(after) ? (changed ? stamp : before.publicationChange) : undefined,
    publicationStatus: hasPublication(after)
      ? (after.publicationStatus ?? publicationOf(before))
      : undefined,
  };
}

// El campo JSONB ya se sincroniza con tareas. Separar los metadatos de las claves de redes al leer.
export function encodeWorkflow(task: TaskItem) {
  const { publicationStatus, productionChange, publicationChange, verification } = task;
  const adPlan = serializeAdPlan(task.adPlan);
  return {
    ...task.platformStatuses,
    ...(publicationStatus || productionChange || publicationChange || adPlan || verification
      ? { _workflow: { publicationStatus, productionChange, publicationChange, adPlan, verification } }
      : {}),
  };
}
export function decodeWorkflow(raw: unknown) {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const meta = data._workflow as Partial<Workflow> | undefined;
  const platformStatuses: Partial<Record<PublishPlatform, PlatformPublishStatus>> = {};
  for (const { id } of PUBLISH_PLATFORMS) {
    const value = data[id];
    if (value === "pendiente" || value === "programado" || value === "publicado")
      platformStatuses[id] = value;
  }
  function change(value?: StageChange) {
    if (
      typeof value?.by === "string" &&
      typeof value.at === "string" &&
      Number.isFinite(Date.parse(value.at))
    )
      return { by: value.by, at: value.at };
  }
  return {
    platformStatuses,
    publicationStatus:
      meta?.publicationStatus && Object.hasOwn(publishing, meta.publicationStatus)
        ? meta.publicationStatus
        : undefined,
    productionChange: change(meta?.productionChange),
    publicationChange: change(meta?.publicationChange),
    adPlan: parseAdPlan(meta?.adPlan),
    verification: parseVerification(meta?.verification),
  };
}
