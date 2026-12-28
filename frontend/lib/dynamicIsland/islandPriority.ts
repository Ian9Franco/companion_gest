import type { MetaSyncRunStatus } from "@/lib/meta/metaSyncState";

export function resolveIslandPrimaryMode(metaStatus: MetaSyncRunStatus): "meta-sync" | "meta-done" | "today" {
  if (metaStatus === "running") return "meta-sync";
  if (metaStatus === "done" || metaStatus === "error") return "meta-done";
  return "today";
}
