/** Regla de visibilidad del botón manual calendario / publicaciones en el rail del dashboard. */
export function shouldShowDashboardShowcaseToggle(
  showcaseOpen: boolean,
  isCompactViewport: boolean,
  hasItems: boolean,
): boolean {
  if (!hasItems) return false;
  if (isCompactViewport) return true;
  return !showcaseOpen;
}