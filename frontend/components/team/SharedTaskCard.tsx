import Link from "next/link";
import { ArrowUpRight, CalendarDays, ListChecks, StickyNote } from "lucide-react";
import {
  TASK_PRIORITY_META,
  TASK_STATUS_META,
  normalizeTaskPriority,
  type TaskItem,
} from "@/lib/types";
import { hasPublication, productionLabel, publicationOf, publishing } from "@/lib/taskWorkflow";
import { getTaskTypeVisual } from "@/lib/taskTypes";
import { trackButtonEdge } from "@/lib/trackButtonEdge";
import { flashHighlightElement } from "@/lib/flashHighlight";

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const shortMonthFormat = new Intl.DateTimeFormat("es-AR", { month: "short" });
const dueDateFormat = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short" });

export function SharedTaskCard({
  task,
  client,
  own,
}: {
  task: TaskItem;
  client?: string;
  own: boolean;
}) {
  const note = Boolean(task.tags?.includes("nota_interna"));
  const planner = hasPublication(task) || note;
  const query = new URLSearchParams({ task: task.id });
  if (planner) {
    query.set("client", task.clientId || "all");
    query.set("year", String(task.planYear));
    query.set("month", String(task.planMonth));
    query.set("day", String(task.planDay));
  }
  const href = (planner ? "/planner?" : "/tasks?") + query.toString();
  const title = task.title.trim() || "Sin título";
  const production = TASK_STATUS_META[task.status];

  if (planner) {
    const date = new Date(task.planYear, task.planMonth, task.planDay);
    const hasValidDate = Number.isFinite(date.getTime()) && task.planDay > 0;
    const monthLabel = hasValidDate
      ? shortMonthFormat.format(date).replace(".", "").toUpperCase()
      : "";
    const publish = hasPublication(task) ? publishing[publicationOf(task)] : null;
    const kind = note ? "Nota interna" : "Planificador";

    return (
      <Link
        href={href}
        prefetch={false}
        data-chat-task-link
        onPointerMove={trackButtonEdge}
        onClick={(event) => flashHighlightElement(event.currentTarget, 900)}
        className={`chat-task-link ui-edge-light group/share relative block w-[19rem] max-w-full min-w-0 rounded-2xl border border-current/15 p-3 text-left outline-offset-2 motion-safe:transition-transform motion-safe:active:scale-[.99] ${
          own ? "chat-bubble-own-quote" : "chat-bubble-other-quote"
        }`}
      >
        <span className="flex min-w-0 items-start gap-2.5">
          {note ? (
            <span className="keep-light grid size-10 shrink-0 place-items-center rounded-xl border border-[#F59E0B]/40 bg-[#FEF3C7] text-[#78350F]">
              <StickyNote className="size-4.5" aria-hidden />
            </span>
          ) : hasValidDate ? (
            <span className="flex w-10 shrink-0 flex-col overflow-hidden rounded-xl border border-current/20 text-center">
              <span className="bg-current/15 py-0.5 text-[8.5px] font-extrabold tracking-wider leading-none">
                {monthLabel}
              </span>
              <span className="py-1 text-[14px] font-black leading-none tabular-nums">
                {String(task.planDay).padStart(2, "0")}
              </span>
            </span>
          ) : (
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-current/10">
              <CalendarDays className="size-4.5" aria-hidden />
            </span>
          )}

          <span className="min-w-0 flex-1">
            <span className="flex min-w-0 items-center justify-between gap-1.5">
              <span className="flex min-w-0 items-center gap-1.5 text-[10.5px] leading-tight">
                <span className="font-extrabold uppercase tracking-wider opacity-90">{kind}</span>
                {client && (
                  <span className="truncate opacity-75" title={client}>
                    · {client}
                  </span>
                )}
              </span>
              <ArrowUpRight
                className="size-4 shrink-0 opacity-80 motion-safe:transition-transform motion-safe:group-hover/share:translate-x-0.5 motion-safe:group-hover/share:-translate-y-0.5"
                aria-hidden
              />
            </span>
            <span className="mt-1 block text-[13px] font-bold leading-snug [overflow-wrap:anywhere]">
              {title}
            </span>
          </span>
        </span>

        <span className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-current/15 pt-2 text-[10.5px] font-medium">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full" style={{ backgroundColor: production.dot }} />
            <span>{publish ? productionLabel(task.status) : production.label}</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            {!note && task.contentType && (
              <span className="rounded-md bg-current/10 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide">
                {task.contentType}
              </span>
            )}
            {publish && (
              <span
                className="keep-light rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                style={{ backgroundColor: publish.bg, color: publish.fg }}
                title="Publicación"
              >
                {publish.label}
              </span>
            )}
          </span>
        </span>
      </Link>
    );
  }

  const dueDate = task.dueDate ? new Date(task.dueDate.slice(0, 10) + "T12:00:00") : null;
  const hasDueDate = Boolean(dueDate && Number.isFinite(dueDate.getTime()));
  const priorityMeta = TASK_PRIORITY_META[normalizeTaskPriority(task.priority)];
  const typeVisual = getTaskTypeVisual(task);
  const totalSubs = task.subtasks?.length ?? 0;
  const doneSubs = totalSubs > 0 ? task.subtasks.filter((s) => s.done).length : 0;

  return (
    <Link
      href={href}
      prefetch={false}
      data-chat-task-link
      onPointerMove={trackButtonEdge}
      onClick={(event) => flashHighlightElement(event.currentTarget, 900)}
      style={{ borderLeftColor: typeVisual.accent }}
      className="chat-task-link ui-edge-light group/share relative block w-[19rem] max-w-full min-w-0 rounded-[4px] border border-[var(--border-subtle)] border-l-4 bg-[var(--bg-surface)] p-3 text-left text-[var(--text-primary)] shadow-[var(--shadow-card)] outline-offset-2 motion-safe:transition-transform motion-safe:active:scale-[.99]"
    >
      <span className="flex min-w-0 items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-[3px] bg-[var(--bg-canvas-alt)] px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--text-secondary)]">
            <ListChecks className="size-3" aria-hidden />
            Tarea
          </span>
          <span
            className="keep-light shrink-0 rounded-[3px] px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wide"
            style={{ backgroundColor: typeVisual.bg, color: typeVisual.fg }}
          >
            {typeVisual.label}
          </span>
          <span
            className="truncate text-[11px] font-semibold text-[var(--text-muted)]"
            title={client || "Interna"}
          >
            {client || "Interna"}
          </span>
        </span>
        <ArrowUpRight
          className="size-4 shrink-0 text-[var(--text-muted)] motion-safe:transition-transform motion-safe:group-hover/share:translate-x-0.5 motion-safe:group-hover/share:-translate-y-0.5 group-hover/share:text-[var(--text-primary)]"
          aria-hidden
        />
      </span>

      <span className="mt-2 block text-[13px] font-bold leading-snug text-[var(--text-primary)] [overflow-wrap:anywhere]">
        {title}
      </span>

      {totalSubs > 0 && (
        <span className="mt-2 flex items-center gap-2 text-[10px] font-semibold text-[var(--text-muted)] tabular-nums">
          <span className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--bg-canvas-alt)]">
            <span
              className="block h-full rounded-full transition-all"
              style={{
                width: `${Math.round((doneSubs / totalSubs) * 100)}%`,
                backgroundColor: production.dot,
              }}
            />
          </span>
          <span>
            {doneSubs}/{totalSubs}
          </span>
        </span>
      )}

      <span className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-[var(--border-subtle)] pt-2">
        <span className="flex flex-wrap items-center gap-1.5">
          <span
            className="keep-light inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
            style={{ backgroundColor: production.bg, color: production.fg }}
          >
            <span className="size-1.5 rounded-full" style={{ backgroundColor: production.dot }} />
            {production.label}
          </span>
          <span
            className="keep-light inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
            style={{ backgroundColor: priorityMeta.bg, color: priorityMeta.fg }}
            title={`Prioridad ${priorityMeta.label}`}
          >
            <span className="size-1.5 rounded-full" style={{ backgroundColor: priorityMeta.dot }} />
            {priorityMeta.label}
          </span>
        </span>
        {hasDueDate && dueDate && (
          <span
            className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--text-muted)]"
            title={`Vence ${dateFormat.format(dueDate)}`}
          >
            <CalendarDays className="size-3" aria-hidden />
            {dueDateFormat.format(dueDate)}
          </span>
        )}
      </span>
    </Link>
  );
}
