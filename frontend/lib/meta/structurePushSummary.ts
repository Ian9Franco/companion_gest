import { CHANGE_KIND_META } from "@/lib/meta/changeFormat";

type SummarySample = {
  entity_name: string;
  change_kind: "added" | "deactivated" | "changed";
};

export function buildMetaStructurePushSummary(
  count: number,
  samples: SummarySample[]
): string {
  if (count <= 0) return "";
  if (count === 1 && samples[0]) {
    const s = samples[0];
    const kind = CHANGE_KIND_META[s.change_kind]?.label ?? s.change_kind;
    const name = s.entity_name.trim() || "cambio";
    return `1 cambio: ${kind} · ${name}`;
  }
  return `${count} cambios nuevos en Meta Ads`;
}