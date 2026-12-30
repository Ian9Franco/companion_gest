"use client";

import * as React from "react";

export type SurfaceTheme = "auto" | "light" | "dark";

function readDocumentTheme(): "light" | "dark" {
  if (typeof document === "undefined") return "light";
  const root = document.documentElement;
  if (root.getAttribute("data-theme") === "night") return "dark";
  if (root.classList.contains("dark")) return "dark";
  return "light";
}

export function useSurfaceTheme(theme: SurfaceTheme = "auto"): "light" | "dark" {
  const [resolved, setResolved] = React.useState<"light" | "dark">(() =>
    theme === "auto" ? "light" : theme,
  );

  React.useEffect(() => {
    if (theme !== "auto") {
      const t = window.setTimeout(() => setResolved(theme), 0);
      return () => window.clearTimeout(t);
    }
    const sync = () => setResolved(readDocumentTheme());
    const init = window.setTimeout(sync, 0);
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "class"],
    });
    return () => {
      window.clearTimeout(init);
      observer.disconnect();
    };
  }, [theme]);

  return theme === "auto" ? resolved : theme;
}
