import React from "react";

/** Marca la página activa para detectar slot RSC desactualizado sin tocar el historial. */
export function RouteMarker({
  route,
  children,
  className = "",
}: {
  route: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div data-route={route} className={`route-root min-w-0 w-full ${className}`}>
      {children}
    </div>
  );
}

export function routeMatchesPath(pathname: string, marker: string): boolean {
  if (marker === "/") return pathname === "/";
  return pathname === marker || pathname.startsWith(`${marker}/`);
}