import type { PointerEvent } from "react";

export function trackButtonEdge(event: PointerEvent<HTMLButtonElement>) {
  if (event.pointerType !== "mouse") return;
  const button = event.currentTarget;
  const bounds = button.getBoundingClientRect();
  button.style.setProperty("--edge-x", `${event.clientX - bounds.left}px`);
  button.style.setProperty("--edge-y", `${event.clientY - bounds.top}px`);
}
