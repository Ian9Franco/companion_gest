import type { ClientCampaign, ClientDossier } from "@/lib/types";

export type MetaSyncChange = {
  kind: "added" | "deactivated" | "changed";
  level: "campaign" | "adset" | "ad";
  externalId: string;
  name: string;
  changes?: string[];
};

type EntitySnap = {
  level: MetaSyncChange["level"];
  externalId: string;
  name: string;
  status?: string;
  dailyBudget?: string;
  objective?: string;
  metaAbsent?: boolean;
};

function walkSynced(dossier: ClientDossier): EntitySnap[] {
  const out: EntitySnap[] = [];
  for (const camp of dossier.activeCampaigns ?? []) {
    if (camp.channel !== "Meta Ads" || !camp.metaSynced || !camp.externalId) continue;
    out.push({
      level: "campaign",
      externalId: camp.externalId,
      name: camp.name,
      status: camp.status,
      dailyBudget: camp.dailyBudget,
      objective: camp.objective,
      metaAbsent: camp.metaAbsent,
    });
    for (const as of camp.adSets ?? []) {
      if (!as.metaSynced || !as.externalId) continue;
      out.push({
        level: "adset",
        externalId: as.externalId,
        name: as.name,
        status: as.status,
        dailyBudget: as.dailyBudget,
        metaAbsent: as.metaAbsent,
      });
      for (const ad of as.ads ?? []) {
        if (!ad.metaSynced || !ad.externalId) continue;
        out.push({
          level: "ad",
          externalId: ad.externalId,
          name: ad.name,
          status: ad.status,
          metaAbsent: ad.metaAbsent,
        });
      }
    }
  }
  return out;
}

function fieldChanges(before: EntitySnap, after: EntitySnap): string[] {
  const keys: (keyof EntitySnap)[] = ["status", "dailyBudget", "objective", "name"];
  const changed: string[] = [];
  for (const key of keys) {
    if (key === "level" || key === "externalId" || key === "metaAbsent") continue;
    const a = before[key];
    const b = after[key];
    if (a !== b && (a || b)) changed.push(String(key));
  }
  return changed;
}

export function computeMetaStructureChanges(
  before: ClientDossier,
  after: ClientDossier,
): MetaSyncChange[] {
  const prev = new Map(walkSynced(before).map((e) => [`${e.level}:${e.externalId}`, e]));
  const next = new Map(walkSynced(after).map((e) => [`${e.level}:${e.externalId}`, e]));
  const changes: MetaSyncChange[] = [];

  for (const [key, afterSnap] of next) {
    const beforeSnap = prev.get(key);
    if (!beforeSnap) {
      if (!afterSnap.metaAbsent) {
        changes.push({
          kind: "added",
          level: afterSnap.level,
          externalId: afterSnap.externalId,
          name: afterSnap.name,
        });
      }
      continue;
    }
    if (!beforeSnap.metaAbsent && afterSnap.metaAbsent) {
      changes.push({
        kind: "deactivated",
        level: afterSnap.level,
        externalId: afterSnap.externalId,
        name: afterSnap.name,
      });
      continue;
    }
    if (afterSnap.metaAbsent) continue;
    const diff = fieldChanges(beforeSnap, afterSnap);
    if (diff.length) {
      changes.push({
        kind: "changed",
        level: afterSnap.level,
        externalId: afterSnap.externalId,
        name: afterSnap.name,
        changes: diff,
      });
    }
  }

  return changes;
}