"use client";

import React from "react";
import { usePathname } from "next/navigation";

/**
 * Wraps the active page segment without remounting ahead of Next's children swap.
 * (Remounting on pathname alone caused URL/content desync on mobile touch nav.)
 */
export function RouteMain({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const pathname = usePathname();
  const tasksBoard = pathname === "/tasks" || pathname === "/team";

  return (
    <div
      className={
        className ??
        (tasksBoard
          ? "flex h-full min-h-0 min-w-0 w-full flex-col"
          : "min-w-0 w-full")
      }
    >
      {children}
    </div>
  );
}