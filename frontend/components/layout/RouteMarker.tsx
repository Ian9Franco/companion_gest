import React from "react";

/** Marca la página activa para detectar slot RSC desactualizado sin tocar el historial. */
export function RouteMarker({
  route,
  children,
}: {
  route: string;
  children: React.ReactNode;
}) {
  return (
    <div data-route={route} className="route-root min-w-0 w-full">
      {children}
    </div>
  );
}

export function routeMatchesPath(pathname: string, marker: string): boolean {
  if (marker === "/") return pathname === "/";
  return pathname === marker || pathname.startsWith(`${marker}/`);
}