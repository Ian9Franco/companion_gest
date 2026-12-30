/** Regla de visibilidad del botón manual calendario / publicaciones en el rail del dashboard. */
export function shouldShowDashboardShowcaseToggle(
  _showcaseOpen: boolean,
  _isCompactViewport: boolean,
  hasItems: boolean,
): boolean {
  return hasItems;
}