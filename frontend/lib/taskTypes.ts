import type { ContentType, TaskItem, WorkItemType } from "@/lib/types";
import { CONTENT_TYPES } from "@/lib/types";

export type TaskTypeVisual = {
  key: string;
  label: string;
  /** Soft fill for badges (`.keep-light` chips on light surfaces). */
  bg: string;
  /** Text on badge fill (dark enough for WCAG on `bg`). */
  fg: string;
  /** Left stripe / accent on cards. */
  accent: string;
};

const CONTENT_TYPE_META: Record<ContentType, TaskTypeVisual> = {
  Video: {
    key: "Video",
    label: "Video",
    bg: "#E5DEFF",
    fg: "#4C1D95",
    accent: "#6366F1",
  },
  Flyer: {
    key: "Flyer",
    label: "Flyer",
    bg: "#FEF3C7",
    fg: "#78350F",
    accent: "#F59E0B",
  },
  Diseño: {
    key: "Diseño",
    label: "Diseño",
    bg: "#FCE7F3",
    fg: "#831843",
    accent: "#EC4899",
  },
  Carrusel: {
    key: "Carrusel",
    label: "Carrusel",
    bg: "#CCFBF1",
    fg: "#115E59",
    accent: "#14B8A6",
  },
  Mailing: {
    key: "Mailing",
    label: "Mailing",
    bg: "#DCFCE7",
    fg: "#14532D",
    accent: "#22C55E",
  },
  Web: {
    key: "Web",
    label: "Web",
    bg: "#DBEAFE",
    fg: "#1E3A8A",
    accent: "#3B82F6",
  },
  Otro: {
    key: "Otro",
    label: "Otro",
    bg: "#F2EFE9",
    fg: "#44403C",
    accent: "#9A968E",
  },
};

const PUBLICATION_META: TaskTypeVisual = {
  key: "publication",
  label: "Publicación",
  bg: "#FEF3C7",
  fg: "#78350F",
  accent: "#EAB308",
};

const UNKNOWN_META: TaskTypeVisual = {
  key: "unknown",
  label: "Sin tipo",
  bg: "#F2EFE9",
  fg: "#5C5A55",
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