/**
 * Retarget every favicon <link> in <head> without removing nodes React/Next own.
 * Next emits multiple icon links (metadata + app/favicon.ico); updating only the
 * first leaves the default Companion favicon visible in the tab.
 */
export function applyFlavorFavicon(href: string): void {
  if (typeof document === "undefined") return;

  const iconLinks = document.head.querySelectorAll<HTMLLinkElement>(
    'link[rel="icon"], link[rel="shortcut icon"]'
  );
  if (iconLinks.length > 0) {
    for (const link of iconLinks) {
      if (link.getAttribute("href") !== href) link.setAttribute("href", href);
    }
    return;
  }

  const created = document.createElement("link");
  created.rel = "icon";
  created.type = "image/x-icon";
  created.href = href;
  created.dataset.companionIcon = "true";
  document.head.appendChild(created);
}

export function flavorFaviconHref(
  flavorId: string | null | undefined,
  faviconPath: string,
  inAppShell: boolean
): string {
  const isFlavorTab =
    inAppShell && Boolean(flavorId) && flavorId !== "companion";
  const base = isFlavorTab ? faviconPath : "/favicon.ico";
  const tag = isFlavorTab ? flavorId : "companion";
  return `${base}?v=${tag}`;
}