"use client";

import React from "react";

/** Contenedor estable del slot de página (la sincronización la da el layout `force-dynamic`). */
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