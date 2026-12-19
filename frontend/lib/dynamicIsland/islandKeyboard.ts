export function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  ) {
    return true;
  }
  return Boolean(target.closest('[contenteditable="true"], [role="textbox"]'));
}

export function hasOpenExternalModal(doc: Document | undefined = typeof document !== "undefined" ? document : undefined): boolean {
  if (!doc) return false;
  return Boolean(
    doc.querySelector(
      'dialog[open], [aria-modal="true"]:not([data-dynamic-island-panel]), [data-activity-history-drawer]',
    ),
  );
}

export function isNewTaskShortcutEvent(input: {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  repeat: boolean;
  defaultPrevented: boolean;
  editableTarget: boolean;
  externalModalOpen: boolean;
}): boolean {
  if (input.defaultPrevented || input.repeat) return false;
  if (input.metaKey || input.ctrlKey || input.altKey) return false;
  if (input.editableTarget || input.externalModalOpen) return false;
  return input.key === "n" || input.key === "N";
}
