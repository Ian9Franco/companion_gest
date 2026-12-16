let running: ViewTransition | undefined;

// El tema se sigue resolviendo en el store. Solo cambia el recorte de la captura nueva.
export function revealTheme(next: string) {
  const root = document.documentElement;
  const apply = () => {
    root.dataset.theme = next;
  };
  if (root.dataset.theme === next) return;
  if (
    !root.dataset.theme ||
    !document.startViewTransition ||
    document.hidden ||
    matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    apply();
    return;
  }
  running?.skipTransition();
  root.dataset.themeReveal = "vertical";
  const transition = document.startViewTransition(apply);
  running = transition;
  void transition.finished.finally(() => {
    if (running === transition) {
      delete root.dataset.themeReveal;
      running = undefined;
    }
  });
}
