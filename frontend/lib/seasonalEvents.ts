import { useSyncExternalStore } from "react";

// Fechas locales inclusivas. Cada edición se retira sola, incluso con la app abierta.
const events = [
  { id: "doomsday-christmas", start: "2026-12-15", end: "2026-12-28" },
  { id: "new-year", start: "2026-12-29", end: "2027-01-04" },
] as const;

export type Season = (typeof events)[number]["id"];

export function seasonalEventAt(now: Date) {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const date = `${now.getFullYear()}-${month}-${day}`;
  return events.find(({ start, end }) => start <= date && date <= end)?.id ?? null;
}

function subscribe(refresh: () => void) {
  let timer: number;
  function schedule() {
    window.clearTimeout(timer);
    const midnight = new Date();
    midnight.setHours(24, 0, 0, 0);
    timer = window.setTimeout(update, Math.max(1, midnight.getTime() - Date.now()));
  }
  function update() {
    refresh();
    schedule();
  }
  schedule();
  document.addEventListener("visibilitychange", update);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", update);
  };
}

export type SeasonPreference = "auto" | Season | "off";

const preferenceKey = "companion_season_preference_v1";
let sessionPreference: SeasonPreference | undefined;

function readPreference(): SeasonPreference {
  if (sessionPreference) return sessionPreference;
  try {
    const value = localStorage.getItem(preferenceKey);
    if (value === "off") return value;
    return events.find((event) => event.id === value)?.id ?? "auto";
  } catch {
    return "auto";
  }
}

function subscribePreference(refresh: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === preferenceKey || event.key === null) refresh();
  }
  window.addEventListener(preferenceKey, refresh);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(preferenceKey, refresh);
    window.removeEventListener("storage", onStorage);
  };
}

export function setSeasonPreference(value: SeasonPreference) {
  try {
    if (value === "auto") localStorage.removeItem(preferenceKey);
    else localStorage.setItem(preferenceKey, value);
    sessionPreference = undefined;
  } catch {
    // Si el navegador bloquea el almacenamiento, conservar la elección en esta pestaña.
    sessionPreference = value;
  }
  window.dispatchEvent(new Event(preferenceKey));
}

export function useSeasonPreference() {
  return useSyncExternalStore(subscribePreference, readPreference, (): SeasonPreference => "auto");
}

export function useSeasonalEvent(): Season | null {
  const preference = useSeasonPreference();
  const scheduled = useSyncExternalStore(subscribe, () => seasonalEventAt(new Date()), () => null);
  if (preference === "off") return null;
  return preference === "auto" ? scheduled : preference;
}

// La tarjeta puede cambiar de columna al completarse. Los destellos sobreviven al cambio.
export function sparkleOnCompletion(control: HTMLElement, status: string) {
  if (status !== "completada" || !control.closest('[data-season]')) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !control.animate) return;
  const box = control.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  for (const offset of [-1, 0, 1]) {
    const star = document.createElement("span");
    star.setAttribute("aria-hidden", "true");
    star.textContent = "✦";
    Object.assign(star.style, {
      position: "fixed", pointerEvents: "none", zIndex: "100", lineHeight: "1",
      left: `${x - 7}px`, top: `${y - 9}px`, color: "var(--holiday-spark)",
      fontSize: offset ? "12px" : "16px",
    });
    document.body.appendChild(star);
    const burst = star.animate([
      { opacity: 0, transform: "translateY(0) scale(.3)" },
      { opacity: 1, offset: .3 },
      { opacity: 0, transform: `translate(${offset * 24}px, ${offset ? -30 : -44}px) rotate(50deg)` },
    ], { duration: 580, easing: "ease-out" });
    burst.onfinish = burst.oncancel = () => star.remove();
  }
}
