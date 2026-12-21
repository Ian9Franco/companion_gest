import type { TaskItem } from "@/lib/types";

export type ProductionCountKey = "pubCount" | "disCount" | "vidCount";

/** Valor para `<input>`: vacío si no hay número. */
export function productionCountInputValue(n?: number | null): string {
  if (n == null) return "";
  return String(n);
}

export function displayProductionCount(n?: number | null): string {
  if (n == null) return "—";
  return String(n);
}

export function parseProductionCountInput(raw: string): number | null {
  const t = raw.trim();
  if (t === "") return null;
  const n = Number(t);
  if (!Number.isFinite(n)) return null;
  return Math.min(99, Math.max(0, Math.floor(n)));
}

export function patchProductionCount(
  key: ProductionCountKey,
  value: number | null
): Partial<TaskItem> {
  return { [key]: value } as Partial<TaskItem>;
}

/** Alerta agenda: todos sin valor o todos en cero. */
export function allProductionCountsEmpty(task: Pick<TaskItem, ProductionCountKey>): boolean {
  return (["pubCount", "disCount", "vidCount"] as const).every((k) => {
    const n = task[k];
    return n == null || n === 0;
  });
}