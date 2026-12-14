"use client";

import React, { createContext, useContext, useMemo } from "react";
import {
  useScrollDirection,
  type VerticalScrollDirection,
} from "@/lib/hooks/useScrollDirection";

type MobileScrollChromeValue = {
  direction: VerticalScrollDirection;
  atTop: boolean;
  compactChrome: boolean;
  /** Hide the mobile top bar while scrolling down. */
  scrollHeaderHidden: boolean;
};

const MobileScrollChromeContext = createContext<MobileScrollChromeValue>({
  direction: "up",
  atTop: true,
  compactChrome: false,
  scrollHeaderHidden: false,
});

export function MobileScrollChromeProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: React.ReactNode;
}) {
  const { direction, atTop, compactChrome } = useScrollDirection({ enabled });

  const value = useMemo<MobileScrollChromeValue>(
    () => ({
      direction,
      atTop,
      compactChrome,
      scrollHeaderHidden: compactChrome,
    }),
    [direction, atTop, compactChrome]
  );

  return (
    <MobileScrollChromeContext.Provider value={value}>
      {children}
    </MobileScrollChromeContext.Provider>
  );
}

export function useMobileScrollChrome() {
  return useContext(MobileScrollChromeContext);
}