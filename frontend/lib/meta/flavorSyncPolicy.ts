export const META_CLIENT_ONLY_FLAVOR = "fanger";
export const META_CLIENT_ONLY_MESSAGE =
  "En este workspace Meta solo se actualiza por cliente o en tandas manuales de hasta 10.";
export const META_MANUAL_BATCH10_ONLY_FANGER_MESSAGE =
  "Este workspace usa sync automático por horas (System User token). No usa tandas manuales de 10; podés refrescar cliente por cliente con cooldown.";

/** Controla el sync automático (cron) y las pasadas masivas "todas" (System User token). */
export function allowsMetaBatchSync(flavor: string | null | undefined): boolean {
  return flavor !== META_CLIENT_ONLY_FLAVOR;
}

/**
 * Controla las tandas manuales acotadas (máximo 10 clientes por pasada):
 * solo habilitado en `fanger` (user token sin cron automático).
 */
export function allowsMetaManualBatch10(flavor: string | null | undefined): boolean {
  return flavor === META_CLIENT_ONLY_FLAVOR;
}

/** True para workspaces con política de user token manual (`fanger`). */
export function usesMetaManualUserTokenPolicy(flavor: string | null | undefined): boolean {
  return flavor === META_CLIENT_ONLY_FLAVOR;
}

export function isMetaBatchMode(mode: unknown): boolean {
  return mode === "batch10" || mode === "all";
}
