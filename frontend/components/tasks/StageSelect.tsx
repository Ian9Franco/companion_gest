"use client";
import type { TaskItem, TeamMember, TaskStatus } from "@/lib/types";
import { TASK_STATUS_META } from "@/lib/types";
import { ListboxSelect } from "@/components/ui/ListboxSelect";
import { adStageLabel, isAdEntry } from "@/lib/planner/adEntry";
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
  compactCellClass?: string;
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
  compactCellClass,
  stage,
}: Props & { stage: "production" | "publication" }) {
  const production = stage === "production";
  const isAd = isAdEntry(task);
  const pub = publicationOf(task);
  const name = production ? "Producción" : isAd ? "Pauta" : "Publicación";
  const changed = production ? task.productionChange : task.publicationChange;
  const meta = production ? TASK_STATUS_META[task.status] : publishing[pub];
  const creator = members.find((m) => m.id === task.createdBy)?.name;
  const title = name + " · " + label(changed, members) + (creator ? "\nCreado por " + creator : "");
  const status = task.status === "planificada" ? "a_planificar" : task.status;
  const stageStyle = {
    backgroundColor: meta.bg,
    color: meta.fg,
    borderColor: `color-mix(in srgb, ${meta.fg} 38%, ${meta.bg})`,
  } as const;

  if (compact) {
    const aria = `${name} de ${task.title || "pieza"}`;
    if (production) {
      const options = productionOptions(task).map((s) => ({
        value: s,
        label: productionLabel(s),
      }));
      return (
        <div
          className={`min-w-0 max-md:flex-1 md:min-w-[8.5rem] md:w-[8.5rem] shrink-0 overflow-visible ${compactCellClass ?? ""}`}
          title={title}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <span className="md:sr-only block text-[10px] font-bold uppercase text-[var(--text-muted)]">
            {name}
          </span>
          <ListboxSelect
            value={status}
            ariaLabel={aria}
            fullLabel
            className="w-full"
            triggerStyle={stageStyle}
            triggerClassName="keep-light hover:brightness-[0.98]"
            options={options}
            onChange={(next) => {
              patch({
                status: next,
                ...(task.status === "planificada" ? { publicationStatus: pub } : {}),
              });
            }}
          />
        </div>
      );
    }

    const pubOptions = (Object.keys(publishing) as PublicationState[])
      .filter((s) => s !== "parcial" || pub === "parcial")
      .filter((s) => s !== "parcial")
      .map((s) => ({ value: s, label: adStageLabel(s, isAd, publishing[s].label) }));

    return (
      <div
        className={`min-w-0 max-md:flex-1 md:min-w-[8.5rem] md:w-[8.5rem] shrink-0 overflow-visible ${compactCellClass ?? ""}`}
        title={title}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <span className="md:sr-only block text-[10px] font-bold uppercase text-[var(--text-muted)]">
          {name}
        </span>
        <ListboxSelect
          value={pub}
          ariaLabel={aria}
          fullLabel
          className="w-full"
          triggerStyle={stageStyle}
          triggerClassName="keep-light hover:brightness-[0.98]"
          options={pubOptions}
          onChange={(next) => patch(publicationPatch(task, next))}
        />
      </div>
    );
  }

  const stageOptions = production
    ? [...productionOptions(task), "finalizada" as TaskStatus].map((s) => ({
        value: s as string,
        label: productionLabel(s),
      }))
    : (Object.keys(publishing) as PublicationState[])
        .filter((s) => s !== "parcial" || pub === "parcial")
        .filter((s) => s !== "parcial")
        .map((s) => ({ value: s as string, label: adStageLabel(s, isAd, publishing[s].label) }));

  return (
    <div className="block min-w-0 space-y-1" title={title} onClick={(e) => e.stopPropagation()}>
      <span className="block text-[10px] font-bold uppercase text-[var(--text-muted)]">
        {name}
      </span>
      <ListboxSelect
        value={(production ? status : pub) as string}
        ariaLabel={name + " de " + task.title}
        fullLabel
        className="w-full"
        triggerStyle={stageStyle}
        triggerClassName="keep-light rounded-xl px-2.5 py-2 text-xs hover:brightness-[0.98]"
        options={stageOptions}
        onChange={(nextVal) => {
          if (production) {
            const next = nextVal as TaskStatus;
            patch({
              status: next,
              ...(task.status === "planificada" ? { publicationStatus: pub } : {}),
            });
          } else {
            patch(publicationPatch(task, nextVal as PublicationState));
          }
        }}
      />
    </div>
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
