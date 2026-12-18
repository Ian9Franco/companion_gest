export const META_CLIENT_ONLY_FLAVOR = "fanger";
export const META_CLIENT_ONLY_MESSAGE = "En este workspace Meta se actualiza desde cada cliente.";

export function allowsMetaBatchSync(flavor: string | null | undefined): boolean {
  return flavor !== META_CLIENT_ONLY_FLAVOR;
}

export function isMetaBatchMode(mode: unknown): boolean {
  return mode === "batch10" || mode === "all";
}
