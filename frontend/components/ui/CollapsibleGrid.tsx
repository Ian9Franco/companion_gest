"use client";

import React from "react";
import { Collapsible } from "./Collapsible";

type CollapsibleGridProps = {
  open: boolean;
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
};

/**
 * Wrapper compatible hacia atrás que delega en `Collapsible` (`AnimatePresence` + `useSurfaceMotion`).
 */
export function CollapsibleGrid({
  open,
  children,
  className = "",
  innerClassName = "",
}: CollapsibleGridProps) {
  return (
    <Collapsible open={open} className={className} innerClassName={innerClassName}>
      {children}
    </Collapsible>
  );
}
