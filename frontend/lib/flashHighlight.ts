const FLASH_CLASS = "target-flash";
const DEFAULT_MS = 1800;

export function flashHighlightElement(
  element: HTMLElement | null | undefined,
  durationMs = DEFAULT_MS
) {
  if (!element) return;
  element.classList.remove(FLASH_CLASS);
  // Reinicia la animación si el mismo mensaje se marca dos veces seguidas.
  void element.offsetWidth;
  element.classList.add(FLASH_CLASS);
  window.setTimeout(() => element.classList.remove(FLASH_CLASS), durationMs);
}

/** Resalta la burbuja (redondeada), no la fila completa del chat. */
export function flashChatMessage(messageId: string): boolean {
  const row = document.getElementById(`msg-${messageId}`);
  if (!row) return false;
  row.scrollIntoView({ behavior: "smooth", block: "center" });
  const bubble = row.querySelector<HTMLElement>("[data-message-bubble]");
  flashHighlightElement(bubble ?? row);
  return true;
}

export function flashTaskCard(taskId: string, durationMs = DEFAULT_MS): boolean {
  const element = document.getElementById(`task-${taskId}`);
  if (!element) return false;
  const reduce =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tall = element.getBoundingClientRect().height > window.innerHeight * 0.7;
  element.scrollIntoView({
    behavior: reduce ? "instant" : "smooth",
    block: tall ? "start" : "center",
    inline: "center",
  });
  flashHighlightElement(element, durationMs);
  return true;
}