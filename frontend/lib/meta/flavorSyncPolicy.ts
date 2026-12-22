export const META_CLIENT_ONLY_FLAVOR = "fanger";
export const META_CLIENT_ONLY_MESSAGE =
  "En este workspace Meta solo se actualiza por cliente o en tandas manuales de hasta 10.";

/** Controla el sync automático (cron) y las pasadas masivas "todas". */
export function allowsMetaBatchSync(flavor: string | null | undefined): boolean {
  return flavor !== META_CLIENT_ONLY_FLAVOR;
}

/** Controla las tandas manuales acotadas (máximo 10 clientes por pasada, nunca automático). */
export function allowsMetaManualBatch10(flavor: string | null | undefined): boolean {
  return Boolean(flavor);
}

export function isMetaBatchMode(mode: unknown): boolean {
  return mode === "batch10" || mode === "all";
}
