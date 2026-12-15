"use client";

import React from "react";

/** Contenedor estable del slot de página dentro del chrome del dashboard. */
export function RouteBody({
  children,
  className,
}: {
  children: React.ReactNode;
  className: string;
}) {
  return (
    <div id="route-slot" className={className}>
      {children}
    </div>
  );
}