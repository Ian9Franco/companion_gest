"use client";
import type { TaskItem, TeamMember, TaskStatus } from "@/lib/types";
import { TASK_STATUS_META } from "@/lib/types";
import { sparkleOnCompletion } from "@/lib/seasonalEvents";
import {
  hasPublication,
  publicationOf,
  publicationPatch,
  publishing,
  productionOptions,
  productionLabel,
  type PublicationState,
  type StageChange,
} from "@/lib/taskWorkflow";

type Props = {
  task: TaskItem;
  members: TeamMember[];
  patch: (changes: Partial<TaskItem>) => void;
  compact?: boolean;
};
function label(change: StageChange | undefined, members: TeamMember[]) {
  if (!change) return "Sin cambios registrados";
  const person = members.find((m) => m.id === change.by)?.name ?? "Miembro anterior";
  return (
    person +
    " · " +
    new Date(change.at).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" })
  );
}

export function StageSelect({
  task,
  patch,
  members,
  compact,
  stage,
}: Props & { stage: "production" | "publication" }) {
  const production = stage === "production";
  const pub = publicationOf(task);
  const name = production ? "Producción" : "Publicación";
  const changed = production ? task.productionChange : task.publicationChange;
  const meta = production ? TASK_STATUS_META[task.status] : publishing[pub];
  const creator = members.find((m) => m.id === task.createdBy)?.name;
  const title = name + " · " + label(changed, members) + (creator ? "\nCreado por " + creator : "");
  const status = task.status === "planificada" ? "a_planificar" : task.status;
  const selectClass =
    "planner-stage-select keep-light min-w-0 w-full cursor-pointer rounded-lg border-2 font-extrabold shadow-[inset_0_1px_0_rgba(255,255,255,0.4)] " +
    (compact ? "px-1.5 py-1 text-[10.5px] max-md:min-w-[4.5rem]" : "px-2.5 py-2 text-xs");
  return (
    <label
      className={compact ? "min-w-0 max-md:flex-1 md:w-[4.75rem] shrink-0" : "block min-w-0 space-y-1"}
      title={title}
      onClick={(e) => e.stopPropagation()}
    >
      <span
        className={
          (compact ? "md:sr-only " : "") +
          "block text-[10px] font-bold uppercase text-[var(--text-muted)]"
        }
      >
        {name}
      </span>
      <select
        aria-label={name + " de " + task.title}
        className={selectClass}
        style={{
          backgroundColor: meta.bg,
          color: meta.fg,
          borderColor: `color-mix(in srgb, ${meta.fg} 38%, ${meta.bg})`,
        }}
        value={production ? status : pub}
        onChange={(e) => {
          if (production) {
            const next = e.target.value as TaskStatus;
            patch({
              status: next,
              ...(task.status === "planificada" ? { publicationStatus: pub } : {}),
            });
            sparkleOnCompletion(e.currentTarget, next);
          } else patch(publicationPatch(task, e.target.value as PublicationState));
        }}
      >
        {production
          ? (compact
              ? productionOptions(task)
              : [...productionOptions(task), "finalizada" as TaskStatus]
            ).map((s) => (
              <option key={s} value={s}>
                {productionLabel(s)}
              </option>
            ))
          : (Object.keys(publishing) as PublicationState[])
              .filter((s) => s !== "parcial" || pub === "parcial")
              .map((s) => (
                <option key={s} disabled={s === "parcial"} value={s}>
                  {publishing[s].label}
                </option>
              ))}
      </select>
    </label>
  );
}

export function StatusAttribution({
  task,
  members,
  creator = false,
}: {
  task: TaskItem;
  members: TeamMember[];
  creator?: boolean;
}) {
  const person = members.find((m) => m.id === task.createdBy);
  return (
    <div className="space-y-1 text-[11px] text-[var(--text-secondary)]">
      {creator && (
        <p>
          Creado por <b>{person?.name ?? "Sin registro"}</b>
        </p>
      )}
      <p>
        <b>{hasPublication(task) ? "Producción" : "Estado"}</b> · {label(task.productionChange, members)}
      </p>
      {hasPublication(task) && (
        <p>
          <b>Publicación</b> · {label(task.publicationChange, members)}
        </p>
      )}
    </div>
  );
}
