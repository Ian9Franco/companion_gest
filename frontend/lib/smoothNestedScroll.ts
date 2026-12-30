"use client";

interface ContainerState {
  targetY: number;
  targetX: number;
  currentY: number;
  currentX: number;
  lastWrittenY: number;
  lastWrittenX: number;
}

const LERP = 0.12;
const STOP_EPSILON = 0.35;
const SCROLLABLE_RE = /(auto|scroll|overlay)/;

function isReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
}

function normalizeWheelDelta(delta: number, mode: number, pageSize: number): number {
  if (mode === 1) return delta * 18; // DOM_DELTA_LINE
  if (mode === 2) return delta * pageSize; // DOM_DELTA_PAGE
  return delta;
}

function canScrollAxis(el: HTMLElement, axis: "y" | "x", delta: number): boolean {
  const style = window.getComputedStyle(el);
  const overflow = axis === "y" ? style.overflowY : style.overflowX;
  if (!SCROLLABLE_RE.test(overflow)) return false;

  if (axis === "y") {
    const max = el.scrollHeight - el.clientHeight;
    if (max <= 1) return false;
    if (delta > 0) return el.scrollTop < max - 0.5;
    if (delta < 0) return el.scrollTop > 0.5;
    return false;
  }

  const max = el.scrollWidth - el.clientWidth;
  if (max <= 1) return false;
  if (delta > 0) return el.scrollLeft < max - 0.5;
  if (delta < 0) return el.scrollLeft > 0.5;
  return false;
}

function findScrollableAncestor(
  start: EventTarget | null,
  deltaX: number,
  deltaY: number,
): { el: HTMLElement; axis: "y" | "x" } | null {
  let node = start instanceof HTMLElement ? start : null;
  const root = document.scrollingElement || document.documentElement;
  const preferHorizontal = Math.abs(deltaX) > Math.abs(deltaY);

  while (node && node !== root && node !== document.body) {
    if (
      node.hasAttribute("data-lenis-prevent") ||
      node.hasAttribute("data-lenis-prevent-wheel") ||
      node.tagName === "SELECT"
    ) {
      return null;
    }

    if (preferHorizontal) {
      if (deltaX !== 0 && canScrollAxis(node, "x", deltaX)) {
        return { el: node, axis: "x" };
      }
      if (deltaY !== 0 && canScrollAxis(node, "y", deltaY)) {
        return { el: node, axis: "y" };
      }
    } else {
      if (deltaY !== 0 && canScrollAxis(node, "y", deltaY)) {
        return { el: node, axis: "y" };
      }
      if (deltaX !== 0 && canScrollAxis(node, "x", deltaX)) {
        return { el: node, axis: "x" };
      }
    }

    node = node.parentElement;
  }

  return null;
}

/**
 * Aplica inercia suave estilo Lenis a todos los contenedores con scroll interno
 * (`overflow-y-auto`, `overflow-x-auto`, modales, drawers, columnas Kanban, etc.)
 * sin interceptar el scroll nativo de `window` (que ya maneja `<ReactLenis root>`).
 */
export function attachNestedSmoothScroll(): () => void {
  if (typeof window === "undefined" || isReducedMotion()) return () => {};

  const active = new Map<HTMLElement, ContainerState>();
  let rafId = 0;
  let lastTime = 0;

  const tick = (now: number) => {
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 1 / 60;
    lastTime = now;
    const factor = 1 - Math.pow(1 - LERP, dt * 60);

    for (const [el, st] of active) {
      if (!el.isConnected) {
        active.delete(el);
        continue;
      }

      // Si el usuario arrastró la barra nativa o un script cambió scrollTop/Left, sincronizamos y soltamos.
      if (
        Math.abs(el.scrollTop - st.lastWrittenY) > 2 ||
        Math.abs(el.scrollLeft - st.lastWrittenX) > 2
      ) {
        active.delete(el);
        continue;
      }

      const maxY = Math.max(0, el.scrollHeight - el.clientHeight);
      const maxX = Math.max(0, el.scrollWidth - el.clientWidth);
      st.targetY = Math.max(0, Math.min(maxY, st.targetY));
      st.targetX = Math.max(0, Math.min(maxX, st.targetX));

      st.currentY += (st.targetY - st.currentY) * factor;
      st.currentX += (st.targetX - st.currentX) * factor;

      const doneY = Math.abs(st.targetY - st.currentY) < STOP_EPSILON;
      const doneX = Math.abs(st.targetX - st.currentX) < STOP_EPSILON;

      if (doneY) st.currentY = st.targetY;
      if (doneX) st.currentX = st.targetX;

      el.scrollTop = st.currentY;
      el.scrollLeft = st.currentX;
      st.lastWrittenY = el.scrollTop;
      st.lastWrittenX = el.scrollLeft;

      if (doneY && doneX) {
        active.delete(el);
      }
    }

    if (active.size > 0) {
      rafId = window.requestAnimationFrame(tick);
    } else {
      rafId = 0;
      lastTime = 0;
    }
  };

  const ensureLoop = () => {
    if (!rafId) {
      lastTime = 0;
      rafId = window.requestAnimationFrame(tick);
    }
  };

  const onWheel = (e: WheelEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey) return;

    const rawX = e.shiftKey && e.deltaX === 0 ? e.deltaY : e.deltaX;
    const rawY = e.shiftKey && e.deltaX === 0 ? 0 : e.deltaY;
    const found = findScrollableAncestor(e.target, rawX, rawY);
    if (!found) return;

    const { el, axis } = found;
    const dy = axis === "y" ? normalizeWheelDelta(rawY, e.deltaMode, el.clientHeight) : 0;
    const dx = axis === "x" ? normalizeWheelDelta(rawX, e.deltaMode, el.clientWidth) : 0;
    if (dy === 0 && dx === 0) return;

    e.preventDefault();

    let st = active.get(el);
    if (!st) {
      st = {
        targetY: el.scrollTop,
        targetX: el.scrollLeft,
        currentY: el.scrollTop,
        currentX: el.scrollLeft,
        lastWrittenY: el.scrollTop,
        lastWrittenX: el.scrollLeft,
      };
      active.set(el, st);
    }

    const maxY = Math.max(0, el.scrollHeight - el.clientHeight);
    const maxX = Math.max(0, el.scrollWidth - el.clientWidth);
    st.targetY = Math.max(0, Math.min(maxY, st.targetY + dy));
    st.targetX = Math.max(0, Math.min(maxX, st.targetX + dx));

    ensureLoop();
  };

  const onTouchStart = () => {
    // En touch dejamos que la inercia nativa del SO tome control inmediato.
    if (active.size > 0) active.clear();
  };

  window.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("touchstart", onTouchStart, { passive: true });

  return () => {
    window.removeEventListener("wheel", onWheel);
    window.removeEventListener("touchstart", onTouchStart);
    if (rafId) window.cancelAnimationFrame(rafId);
    active.clear();
  };
}
