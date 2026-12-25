"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { SpatialGridReveal } from "@/components/ui/SpatialGridReveal";

/**
 * Contenedor estable del slot de página dentro del chrome del dashboard.
 * Aplica la animación reutilizable `SpatialGridReveal` al cambiar de vista en todos los themes.
 */
export function RouteBody({
  children,
  className,
}: {
  children: React.ReactNode;
  className: string;
}) {
  const pathname = usePathname();
  return (
    <div id="route-slot" className={className}>
      <SpatialGridReveal revealKey={pathname} className="min-w-0 min-h-0 w-full flex-1 flex flex-col">
        {children}
      </SpatialGridReveal>
    </div>
  );
}
