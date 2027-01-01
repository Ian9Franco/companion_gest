import type { Subtask } from "@/lib/types";

export type TaskCommentKind =
  | "comment"
  | "delivery"
  | "approval"
  | "changes_requested"
  | "status_change"
  | "assignment"
  | "subtask";

export const TASK_SYSTEM_KINDS = new Set<TaskCommentKind>([
  "status_change",
  "assignment",
  "subtask",
]);

export interface TaskAttachment {
  url: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
}

export interface TaskCommentRecord {
  id: string;
  flavorId: string;
  taskId: string;
  authorId: string;
  authorName: string;
  viaAgent: boolean;
  kind: TaskCommentKind;
  body: string;
  replyToId: string | null;
  attachments: TaskAttachment[];
  reactions: Record<string, string[]>;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export function isSystemTaskComment(kind: TaskCommentKind): boolean {
  return TASK_SYSTEM_KINDS.has(kind);
}

/** Calcula progreso automático (0..100) a partir de subtareas cuando existen. */
export function computeSubtaskProgress(
  subtasks: Subtask[] | undefined,
  fallbackProgress = 0
): number {
  if (!subtasks || subtasks.length === 0) {
    return Math.max(0, Math.min(100, Math.round(fallbackProgress)));
  }
  const done = subtasks.filter((s) => s.done).length;
  return Math.round((done / subtasks.length) * 100);
}

export function mapTaskCommentRow(row: Record<string, unknown>): TaskCommentRecord {
  const rawAttachments = Array.isArray(row.attachments) ? row.attachments : [];
  const rawReactions =
    row.reactions && typeof row.reactions === "object" && !Array.isArray(row.reactions)
      ? (row.reactions as Record<string, string[]>)
      : {};
  return {
    id: String(row.id ?? ""),
    flavorId: String(row.flavor_id ?? ""),
    taskId: String(row.task_id ?? ""),
    authorId: String(row.author_id ?? ""),
    authorName: String(row.author_name ?? "Miembro"),
    viaAgent: Boolean(row.via_agent),
    kind: (typeof row.kind === "string" ? row.kind : "comment") as TaskCommentKind,
    body: String(row.body ?? ""),
    replyToId: typeof row.reply_to_id === "string" ? row.reply_to_id : null,
    attachments: rawAttachments.filter(
      (a): a is TaskAttachment => Boolean(a && typeof a === "object" && "url" in a)
    ),
    reactions: rawReactions,
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? row.created_at ?? ""),
    deletedAt: typeof row.deleted_at === "string" ? row.deleted_at : null,
  };
}
