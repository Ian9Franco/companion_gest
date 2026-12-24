"use client";

import React from "react";

type CollapsibleGridProps = {
  open: boolean;
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
};

/** Smooth height + opacity collapse using CSS grid 0fr/1fr — avoids `height: auto` jank. */
export function CollapsibleGrid({ open, children, className = "", innerClassName = "" }: CollapsibleGridProps) {
  return (
    <div
      className={`grid min-w-0 transition-[grid-template-rows,opacity] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
        open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
      } ${className}`}
      aria-hidden={!open}
    >
      <div
        className={`min-h-0 min-w-0 max-w-full transition-transform duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          open ? "overflow-visible translate-y-0" : "overflow-hidden -translate-y-2"
        } ${innerClassName}`}
      >
        {children}
      </div>
    </div>
  );
}