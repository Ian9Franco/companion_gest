"use client";

import { useLayoutEffect, useRef, type ComponentProps } from "react";

// Medir en coordenadas locales mantiene la pastilla alineada incluso al cambiar de fila.
export function SlidingGroup({ children, className, ...props }: ComponentProps<"div">) {
  const host = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const root = host.current!;
    const indicator = pill.current!;
    const sync = () => {
      const active = root.querySelector<HTMLElement>(':scope > button[aria-pressed="true"]');
      indicator.hidden = !active;
      if (!active) return;
      indicator.style.transform = `translate3d(${active.offsetLeft}px,${active.offsetTop}px,0)`;
      indicator.style.width = active.offsetWidth + "px";
      indicator.style.height = active.offsetHeight + "px";
    };
    sync();
    const sizes = new ResizeObserver(sync);
    sizes.observe(root);
    root.querySelectorAll(":scope > button").forEach((b) => sizes.observe(b));
    const observer = new MutationObserver(sync);
    observer.observe(root, { subtree: true, attributeFilter: ["aria-pressed"], childList: true });
    return () => {
      sizes.disconnect();
      observer.disconnect();
    };
  }, []);
  return (
    <div role="group" {...props} ref={host} className={"sliding-group " + className}>
      <span className="sliding-marker" aria-hidden ref={pill} />
      {children}
    </div>
  );
}
