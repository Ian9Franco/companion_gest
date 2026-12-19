/** Copy de la píldora compacta — no mezclar “día sin tareas” con modo ocupado del store. */
export const ISLAND_COPY = {
  /** Sin entregas hoy y el usuario no está en modo ocupado / en llamada. */
  dayFree: "Día libre",
  /** `useAppStore().isBusy` — distinto de dayFree. */
  onCall: "En llamada",
  allDone: "Listo",
} as const;