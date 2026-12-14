import type { ContentType, TaskItem, WorkItemType } from "@/lib/types";
import { CONTENT_TYPES } from "@/lib/types";

export type TaskTypeVisual = {
  key: string;
  label: string;
  /** Soft fill for badges (works on dark UI panels). */
  bg: string;
  /** Text on badge fill. */
  fg: string;
  /** Left stripe / accent on cards. */
  accent: string;
};

const CONTENT_TYPE_META: Record<ContentType, TaskTypeVisual> = {
  Video: {
    key: "Video",
    label: "Video",
    bg: "rgba(88, 101, 242, 0.22)",
    fg: "#C7D2FE",
    accent: "#6366F1",
  },
  Flyer: {
    key: "Flyer",
    label: "Flyer",
    bg: "rgba(245, 158, 11, 0.24)",
    fg: "#FDE68A",
    accent: "#F59E0B",
  },
  Diseño: {
    key: "Diseño",
    label: "Diseño",
    bg: "rgba(236, 72, 153, 0.2)",
    fg: "#FBCFE8",
    accent: "#EC4899",
  },
  Carrusel: {
    key: "Carrusel",
    label: "Carrusel",
    bg: "rgba(20, 184, 166, 0.22)",
    fg: "#99F6E4",
    accent: "#14B8A6",
  },
  Mailing: {
    key: "Mailing",
    label: "Mailing",
    bg: "rgba(34, 197, 94, 0.2)",
    fg: "#BBF7D0",
    accent: "#22C55E",
  },
  Web: {
    key: "Web",
    label: "Web",
    bg: "rgba(59, 130, 246, 0.22)",
    fg: "#BFDBFE",
    accent: "#3B82F6",
  },
  Otro: {
    key: "Otro",
    label: "Otro",
    bg: "rgba(154, 150, 142, 0.28)",
    fg: "#E8E6E1",
    accent: "#9A968E",
  },
};

const PUBLICATION_META: TaskTypeVisual = {
  key: "publication",
  label: "Publicación",
  bg: "rgba(250, 204, 21, 0.22)",
  fg: "#FEF08A",
  accent: "#EAB308",
};

const UNKNOWN_META: TaskTypeVisual = {
  key: "unknown",
  label: "Sin tipo",
  bg: "rgba(107, 114, 128, 0.25)",
  fg: "#E5E7EB",
  accent: "#6B7280",
};

function normalizeContentType(value: string | undefined): ContentType | null {
  if (!value) return null;
  const trimmed = value.trim();
  if ((CONTENT_TYPES as string[]).includes(trimmed)) return trimmed as ContentType;
  return null;
}

/** Primary deliverable label for list/kanban (content type + publication fallback). */
export function getTaskTypeVisual(
  task: { contentType?: string; itemType?: WorkItemType }
): TaskTypeVisual {
  const content = normalizeContentType(task.contentType);
  if (content) return CONTENT_TYPE_META[content];

  if (task.itemType === "publication") return PUBLICATION_META;

  if (task.contentType?.trim()) {
    return {
      ...UNKNOWN_META,
      key: task.contentType,
      label: task.contentType.trim(),
    };
  }

  return UNKNOWN_META;
}

export function getTaskTypeVisualByKey(
  contentType: string | undefined,
  itemType?: WorkItemType
): TaskTypeVisual {
  return getTaskTypeVisual({ contentType: contentType ?? "", itemType });
}