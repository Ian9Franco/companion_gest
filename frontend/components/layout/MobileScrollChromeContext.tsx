"use client";

import React from "react";
import { useMobileScrollChromeSync } from "@/lib/hooks/useScrollDirection";

/** Attaches passive scroll chrome sync (DOM-only). No context re-renders on scroll. */
export function MobileScrollChromeProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: React.ReactNode;
}) {
  useMobileScrollChromeSync({ enabled });
  return <>{children}</>;
}