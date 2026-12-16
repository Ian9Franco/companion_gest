import { useEffect, useSyncExternalStore } from "react";

const event = "companion:client-view";
function subscribe(update: () => void) {
  window.addEventListener(event, update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener(event, update);
    window.removeEventListener("storage", update);
  };
}
function read(key: string) {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}
// Las ediciones de tareas y mensajes no deben cambiar el orden de las fichas vistas.
export function useViewedClients(
  flavor: string | null | undefined,
  user: string | undefined,
  id?: string,
) {
  const key = flavor && user ? "companion_views_clients_" + flavor + "_" + user : "";
  const raw = useSyncExternalStore(
    subscribe,
    () => (key ? read(key) : ""),
    () => "",
  );
  useEffect(() => {
    if (!id || !key) return;
    const list = read(key).split(",").filter(Boolean);
    if (list[0] === id) return;
    try {
      localStorage.setItem(key, [id, ...list.filter((saved) => saved !== id)].slice(0, 20).join(","));
      window.dispatchEvent(new Event(event));
    } catch {
      /* Navegación privada sin almacenamiento. */
    }
  }, [key, id]);
  return raw.split(",").filter(Boolean);
}
